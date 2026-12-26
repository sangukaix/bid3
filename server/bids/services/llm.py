"""Per-feature model selection. Cloud credentials never go to the local server."""

import json
import os
import re
import threading
from contextvars import ContextVar

import requests
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.runnables import RunnableLambda
from langchain_openai import ChatOpenAI
from openai import OpenAI
from maintenance.routing import local_ai_locked, validate_model_name

LOCAL_MODEL_LOCK = threading.Lock()
TASK_KEEP_ALIVE = ContextVar('bid_local_keep_alive', default=None)


def local_only():
    from maintenance.routing import read_config
    if local_ai_locked():
        return True
    config = read_config()
    mode = config["mode"] if config else os.getenv("AI_MODE", "hybrid").strip().lower()
    if mode not in {"local", "hybrid"}:
        raise ValueError("AI_MODE는 local 또는 hybrid여야 합니다.")
    return mode == "local"


def ollama_base_url(base_url=None):
    if base_url is None:
        base_url = os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434")
    base_url = base_url.rstrip("/")
    if local_ai_locked() and not re.fullmatch(r"http://127\.0\.0\.1:[0-9]{1,5}", base_url):
        raise ValueError("로컬 AI 전용 모드에서는 이 PC의 Ollama 주소만 사용할 수 있습니다.")
    return base_url


def ollama_session():
    session = requests.Session()
    if local_ai_locked():
        # The OS proxy and .netrc must never receive local prompts or credentials.
        session.trust_env = False
    return session


def ollama_chat(payload, timeout, *, base_url=None):
    """One local transport for text and images, including direct model instances."""
    model = validate_model_name("ollama", payload["model"])
    url = ollama_base_url(base_url) + "/api/chat"
    if model.split(":")[0].lower() == "gemma4":
        # The bundled Gemma4 draft runner can fail on this machine.
        payload["options"]["draft_num_predict"] = 0
    with LOCAL_MODEL_LOCK, ollama_session() as session:
        for attempt in range(2):
            response = session.post(url, json=payload, timeout=(10, timeout), allow_redirects=False)
            if response.status_code in range(300, 400):
                raise ValueError("Ollama 요청의 주소 변경을 차단했습니다.")
            # Retry only the observed transient Gemma4 initialization failure.
            if attempt == 0 and response.status_code == 500:
                try:
                    if "Gemma4Assistant requires ctx_other" in str(response.json().get("error", "")):
                        continue
                except (ValueError, AttributeError):
                    pass
            response.raise_for_status()
            data = response.json()
            if data.get("error"):
                raise ValueError("로컬 모델 요청에 실패했습니다: " + str(data["error"]))
            return data


def ollama_schema(schema):
    """Keep structure/enums; validate string bounds with Pydantic after decoding.

    Some llama.cpp grammars cannot compile very large bounded strings.
    """
    if isinstance(schema, list):
        return [ollama_schema(item) for item in schema]
    if not isinstance(schema, dict):
        return schema
    result = {}
    for key, value in schema.items():
        if key in {"minLength", "maxLength", "pattern", "format"}:
            continue
        if key in {"properties", "$defs"}:
            result[key] = {name: ollama_schema(item) for name, item in value.items()}
        else:
            result[key] = ollama_schema(value)
    return result


class LocalOutputLimitError(ValueError):
    """The local response ended before it was complete."""


class OllamaChatModel(BaseChatModel):
    """Native Ollama API so context size and thinking are explicitly controlled."""

    model: str
    base_url: str = "http://127.0.0.1:11434"
    timeout: float = 180
    num_ctx: int = 16384
    num_predict: int = 800

    @property
    def _llm_type(self):
        return "bid3-ollama"

    def _generate(self, messages, stop=None, run_manager=None, **kwargs):
        roles = {"human": "user", "ai": "assistant", "system": "system"}
        wire_messages = []
        for message in messages:
            if message.type not in roles or not isinstance(message.content, str):
                raise ValueError("로컬 텍스트 모델에는 텍스트 메시지만 전달할 수 있습니다.")
            wire_messages.append({"role": roles[message.type], "content": message.content})
        # Bound input conservatively by UTF-8 bytes; do not let Ollama silently
        # discard the beginning of a long source document.
        input_bound = sum(len(m["content"].encode("utf-8")) + 64 for m in wire_messages)
        schema_bound = len(json.dumps(kwargs.get("format", {}), ensure_ascii=False).encode("utf-8"))
        if input_bound + schema_bound + self.num_predict + 512 > self.num_ctx:
            raise ValueError(
                "문서가 로컬 모델의 안전한 입력 범위를 초과했습니다. "
                "문서를 나누거나 LOCAL_LLM_CONTEXT를 늘려 주세요."
            )
        payload = {
            "model": self.model,
            "messages": wire_messages,
            "stream": False,
            "think": False,
            "keep_alive": TASK_KEEP_ALIVE.get() or os.getenv("LOCAL_LLM_KEEP_ALIVE", "0"),
            "options": {
                "temperature": 0,
                "num_ctx": self.num_ctx,
                "num_predict": self.num_predict,
            },
        }
        if stop:
            payload["options"]["stop"] = stop
        if "format" in kwargs:
            payload["format"] = kwargs["format"]
        data = ollama_chat(payload, self.timeout, base_url=self.base_url)
        if data.get("done_reason") == "length":
            raise LocalOutputLimitError("로컬 모델 출력 한도에 도달했습니다. 출력량 설정을 확인하세요.")
        content = data["message"]["content"]
        return ChatResult(generations=[ChatGeneration(message=AIMessage(content=content))])

    def with_structured_output(self, schema, **kwargs):
        if kwargs:
            raise ValueError("지원하지 않는 구조화 출력 옵션입니다.")
        if isinstance(schema, dict):
            schema_json, parser = schema, json.loads
        else:
            schema_json, parser = schema.model_json_schema(), schema.model_validate_json
        return self.bind(format=ollama_schema(schema_json)) | RunnableLambda(lambda message: parser(message.content))


def model_selection(role, default_model):
    from maintenance.routing import read_config
    config = read_config()
    if config and role in config["routes"]:
        route = config["routes"][role]
        return route["provider"], route["model"]
    provider = "ollama" if local_only() else os.getenv(f"{role}_PROVIDER", "openai").strip().lower()
    if provider not in {"openai", "ollama"}:
        raise ValueError(f"{role}_PROVIDER는 openai 또는 ollama여야 합니다.")
    if provider == "ollama":
        model = os.getenv(f"{role}_LOCAL_MODEL") or os.getenv("LOCAL_LLM_MODEL", "gemma4:26b")
        validate_model_name(provider, model)
    else:
        model = os.getenv(f"{role}_MODEL") or default_model
    return provider, model


def build_text_model(role, default_model, max_tokens, reasoning_effort="low"):
    provider, model = model_selection(role, default_model)
    if provider == "ollama":
        return OllamaChatModel(
            model=model,
            base_url=ollama_base_url(),
            timeout=float(os.getenv("LOCAL_LLM_TIMEOUT", "300")),
            num_ctx=int(os.getenv("LOCAL_LLM_CONTEXT", "32768")),
            num_predict=min(max_tokens, int(os.getenv("LOCAL_LLM_MAX_OUTPUT", "4096"))),
        )
    options = {
        **cloud_options(),
        "model": model,
        "max_completion_tokens": max_tokens,
        "store": False,
    }
    if model.startswith(("gpt-5", "gpt-6")):
        options.update(reasoning_effort=reasoning_effort, use_responses_api=True)
    else:
        options["temperature"] = 0
    return ChatOpenAI(**options)


def cloud_options():
    if local_only():
        raise ValueError("로컬 모드에서는 OpenAI 호출이 차단됩니다.")
    return {
        "api_key": os.getenv("OPENAI_API_KEY"),
        "base_url": os.getenv("BID_OPENAI_BASE_URL", "https://api.openai.com/v1"),
        "timeout": float(os.getenv("OPENAI_TIMEOUT", "180")),
        "max_retries": int(os.getenv("OPENAI_MAX_RETRIES", "1")),
    }


def cloud_client(**overrides):
    return OpenAI(**{**cloud_options(), **overrides})
