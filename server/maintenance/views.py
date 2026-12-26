import os
import requests
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response
from bids.services.llm import ollama_base_url, ollama_session
from .routing import read_config, defaults, save_config, local_ai_locked, ROLES

@api_view(["GET","PUT"])
@permission_classes([IsAdminUser])
def routing(request):
    try:
        config=read_config()
        if request.method=="PUT":
            config=save_config(request.data,request.user.username)
        locked = local_ai_locked()
        return Response({"config":config or defaults(),"saved":config is not None,"roles":ROLES,
                         "local_ai_locked":locked,
                         "openai_key_configured":not locked and bool(os.getenv("OPENAI_API_KEY")),
                         "note":"자동 폴백 없음. 키워드 검색·공개 웹 조회는 유지합니다. OpenAI 잔액은 확인하지 않습니다."})
    except ValueError as error:
        return Response({"error":str(error)},status=400)

@api_view(["GET"])
@permission_classes([IsAdminUser])
def status(request):
    locked = local_ai_locked()
    openai_status = "서버에서 차단됨" if locked else ("키 등록됨 · 잔액/실행 미확인" if os.getenv("OPENAI_API_KEY") else "키 없음")
    try:
        with ollama_session() as session:
            response=session.get(ollama_base_url()+"/api/tags",timeout=(3,5),allow_redirects=False)
        if response.status_code in range(300, 400):
            raise ValueError("Ollama 요청의 주소 변경을 차단했습니다.")
        response.raise_for_status()
        data = response.json()
        if not isinstance(data, dict) or not isinstance(data.get("models"), list):
            raise ValueError("Ollama 모델 목록을 확인할 수 없습니다.")
        models=[m["name"] for m in data["models"] if isinstance(m,dict) and isinstance(m.get("name"),str)]
        return Response({"ollama_reachable":True,"models":models,"openai":openai_status})
    except (requests.RequestException,ValueError):
        return Response({"ollama_reachable":False,"models":[],"openai":openai_status})
