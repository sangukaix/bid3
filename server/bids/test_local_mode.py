import os
import json
from io import BytesIO
import tempfile
import requests
from unittest.mock import patch
from django.test import SimpleTestCase, override_settings
from django.core.files.uploadedfile import SimpleUploadedFile
from langchain_core.messages import AIMessage
from langchain_core.prompts import ChatPromptTemplate
from pydantic import BaseModel
from PIL import Image
from bids.services.llm import cloud_options, model_selection, OllamaChatModel
from bids.services.local_context import fit_inputs, summarize_evidence, split_bytes
from bids.services.business_registration import extract_business_registration
from bids.services.web_references import SearchParser, search_public_references
from bids.services.rag.keyword_store import search_mode

class Result(BaseModel):
    answer: str

@patch.dict(os.environ, {"AI_MODE": "local"})
class LocalModeTests(SimpleTestCase):
    def test_missing_local_model_setting_defaults_to_gemma_and_keeps_explicit_override(self):
        from maintenance.routing import defaults
        with patch.dict(os.environ, {'AI_MODE':'local'}, clear=True), patch('maintenance.routing.read_config', return_value=None):
            self.assertEqual(model_selection('PROPOSAL','cloud-default'), ('ollama','gemma4:26b'))
            self.assertEqual(defaults()['routes']['PROPOSAL']['model'], 'gemma4:26b')
            with patch.dict(os.environ, {'PROPOSAL_LOCAL_MODEL':'qwen3:14b'}):
                self.assertEqual(model_selection('PROPOSAL','cloud-default'), ('ollama','qwen3:14b'))

    @patch('bids.services.llm.requests.Session.post')
    def test_gemma_disables_broken_draft_runner_without_changing_base_model(self,post):
        post.return_value.json.return_value={'message':{'content':'확인'}}
        model=OllamaChatModel(model='gemma4:26b',num_ctx=32768,num_predict=400)
        self.assertEqual(model.invoke('검증').content,'확인')
        payload=post.call_args.kwargs['json']
        self.assertEqual(payload['model'],'gemma4:26b')
        self.assertEqual(payload['options'],{'temperature':0,'num_ctx':32768,'num_predict':400,'draft_num_predict':0})
        OllamaChatModel(model='qwen3:14b').invoke('검증')
        self.assertNotIn('draft_num_predict',post.call_args.kwargs['json']['options'])

    @patch('bids.services.llm.requests.Session.post')
    def test_gemma_context_initialization_failure_retries_same_local_request_once(self,post):
        def response(status,data):
            result=requests.Response();result.status_code=status;result._content=json.dumps(data).encode()
            return result
        failed=response(500,{'error':'Gemma4Assistant requires ctx_other to be set; failed to initialize the context'})
        succeeded=response(200,{'message':{'content':'정상 응답'}})
        post.side_effect=[failed,succeeded]
        self.assertEqual(OllamaChatModel(model='gemma4:26b').invoke('검증').content,'정상 응답')
        self.assertEqual(post.call_count,2)
        self.assertEqual(post.call_args_list[0],post.call_args_list[1])
        post.reset_mock();post.side_effect=[failed,failed]
        with self.assertRaises(requests.HTTPError):
            OllamaChatModel(model='gemma4:26b').invoke('검증')
        self.assertEqual(post.call_count,2)

    @patch('bids.services.llm.requests.Session.post')
    def test_other_local_http_errors_are_not_retried(self,post):
        for status in (400,401,404,429,500,503):
            with self.subTest(status=status):
                failed=requests.Response();failed.status_code=status;failed._content=b'{"error":"unrelated error"}'
                post.reset_mock();post.side_effect=None;post.return_value=failed
                with self.assertRaises(requests.HTTPError):
                    OllamaChatModel(model='gemma4:26b').invoke('검증')
                self.assertEqual(post.call_count,1)

    @patch('bids.services.llm.requests.Session.post')
    def test_task_model_retention_does_not_change_other_calls(self, post):
        from bids.services.llm import TASK_KEEP_ALIVE
        post.return_value.json.return_value={'message':{'content':'확인'}}
        model=OllamaChatModel(model='gemma4:26b')
        with patch.dict(os.environ,{'LOCAL_LLM_KEEP_ALIVE':'0'}):
            token=TASK_KEEP_ALIVE.set('1m')
            try:
                model.invoke('검증')
                self.assertEqual(post.call_args.kwargs['json']['keep_alive'],'1m')
            finally:
                TASK_KEEP_ALIVE.reset(token)
            model.invoke('검증')
            self.assertEqual(post.call_args.kwargs['json']['keep_alive'],'0')

    def test_local_mode_blocks_cloud_and_vector(self):
        with patch.dict(os.environ, {"ANALYSIS_PROVIDER": "openai", "RAG_SEARCH_MODE": "vector"}):
            self.assertEqual(model_selection("ANALYSIS", "gpt-4o-mini")[0], "ollama")
            self.assertEqual(search_mode(), "keyword")
            with self.assertRaises(ValueError):
                cloud_options()

    def test_invalid_mode_does_not_enable_cloud(self):
        with patch.dict(os.environ, {"AI_MODE": "locla", "BID3_FORCE_LOCAL_AI": "0"}):
            with self.assertRaises(ValueError):
                cloud_options()

    def test_locked_mode_ignores_cloud_provider_and_requires_loopback(self):
        from bids.services.llm import build_text_model
        with patch.dict(os.environ, {"AI_MODE": "hybrid", "ANALYSIS_PROVIDER": "openai",
                                     "BID3_FORCE_LOCAL_AI": "1", "OLLAMA_BASE_URL": "http://127.0.0.1:11435",
                                     "LOCAL_LLM_MODEL": "gemma4:12b"}, clear=True):
            model = build_text_model("ANALYSIS", "unused", 800)
            self.assertIsInstance(model, OllamaChatModel)
            self.assertEqual(model.model, "gemma4:12b")
            self.assertEqual(model.base_url, "http://127.0.0.1:11435")
            with patch.dict(os.environ, {"OLLAMA_BASE_URL": "https://example.invalid"}):
                with self.assertRaisesRegex(ValueError, "Ollama 주소"):
                    build_text_model("ANALYSIS", "unused", 800)

    @patch.dict(os.environ, {"BID3_FORCE_LOCAL_AI": "1", "LOCAL_LLM_MODEL": "gemma4:cloud",
                             "PRESENTATION_LOCAL_MODEL": "gemma4:cloud", "LOCAL_VISION_MODEL": "gemma4:cloud"},
                clear=True)
    @patch("requests.adapters.HTTPAdapter.send")
    def test_locked_mode_rejects_nonlocal_models_before_sending_content(self, send):
        from presentation_studio.ai import model_name
        with self.assertRaisesRegex(ValueError, "로컬 모델"):
            model_selection("PROPOSAL", "unused")
        with self.assertRaisesRegex(ValueError, "로컬 모델"):
            model_name()
        with self.assertRaisesRegex(ValueError, "Ollama 주소"):
            OllamaChatModel(model="gemma4:12b", base_url="https://example.invalid").invoke("문서")
        with self.assertRaisesRegex(ValueError, "로컬 모델"):
            OllamaChatModel(model="gemma4:cloud").invoke("문서")
        image = BytesIO()
        Image.new("RGB", (8, 8)).save(image, format="PNG")
        with self.assertRaisesRegex(ValueError, "로컬 모델"):
            extract_business_registration(SimpleUploadedFile("sample.png", image.getvalue(), content_type="image/png"))
        send.assert_not_called()

    @patch.dict(os.environ, {"BID3_FORCE_LOCAL_AI": "1", "HTTP_PROXY": "http://proxy.invalid:3128",
                             "ALL_PROXY": "http://proxy.invalid:3128", "NO_PROXY": ""}, clear=True)
    @patch("requests.adapters.HTTPAdapter.send")
    def test_local_content_bypasses_os_proxies_and_rejects_http_redirects(self, send):
        redirect = requests.Response()
        redirect.url = "http://127.0.0.1:11434/api/chat"
        redirect.request = requests.Request("POST", redirect.url).prepare()
        redirect.status_code = 307
        redirect.headers["Location"] = "https://example.invalid/api/chat"
        redirect._content = b""
        send.return_value = redirect
        with self.assertRaisesRegex(ValueError, "주소 변경"):
            OllamaChatModel(model="gemma4:12b").invoke("문서")
        send.assert_called_once()
        self.assertEqual(send.call_args.args[0].url, redirect.url)
        self.assertFalse(send.call_args.kwargs["proxies"])

    def test_ollama_schema_preserves_properties_but_drops_grammar_bounds(self):
        from bids.services.llm import ollama_schema
        from pydantic import Field, ValidationError
        class Bounded(BaseModel):
            content: str = Field(max_length=2)
        schema = ollama_schema(Bounded.model_json_schema())
        self.assertNotIn("maxLength", schema["properties"]["content"])
        self.assertIn("content", schema["properties"])
        with self.assertRaises(ValidationError):
            Bounded.model_validate_json('{"content":"long"}')

    def test_uncertain_and_manual_values_are_not_completed(self):
        from bids.services.rag.quantitative import add_completion_summary
        report = add_completion_summary({"forms": [{"fields": [
            {"label":"성명", "value":"성명 미제공", "status":"작성 완료"},
            {"label":"서명", "value":"홍길동", "status":"직접 확인"},
            {"label":"회사명", "value":"테스트교육", "status":"작성 완료"},
        ]}]})
        self.assertEqual(report["completion"]["completed_fields"], 1)
        self.assertEqual(report["completion"]["direct_review_fields"], 2)

    @patch("bids.services.web_references._download_html",
           return_value=("https://example.com/", "<title>자료</title><p>기간 30일</p>"))
    def test_public_url_returns_page_text_and_real_source(self, download):
        text, sources = search_public_references("https://example.com/")
        self.assertIn("기간 30일", text)
        self.assertEqual(sources[0]["url"], "https://example.com/")

    @patch("bids.services.rag.proposal.structured_chain")
    def test_local_slide_output_maps_exact_targets_and_rejects_invented_targets(self, chain_factory):
        from bids.services.rag.proposal import build_local_slide_plan
        from pydantic import ValidationError
        def create_chain(prompt, model, schema):
            with self.assertRaises(ValidationError):
                schema.model_validate({"edits":{"invented":"수정","shape-0":None},"review_notes":[]})
            from unittest.mock import Mock
            chain = Mock()
            chain.invoke.return_value = schema.model_validate({
                "edits":{"shape-0":"새 제목"},"review_notes":[]})
            return chain
        chain_factory.side_effect = create_chain
        result = build_local_slide_plan({
            "slide_number":1, "title":"기존", "elements":[{"target":"shape-0","text":"기존"}]}, {})
        self.assertEqual(result.slide_changes[0].action, "UPDATE")
        self.assertEqual(result.slide_changes[0].text_changes[0].original_text, "기존")
        self.assertEqual(result.slide_changes[0].text_changes[0].revised_text, "새 제목")
        self.assertEqual(result.added_slides, [])

    @patch("bids.services.proposal_text_fit.structured_chain")
    @patch("bids.services.rag.proposal.structured_chain")
    def test_oversized_text_retries_before_accepting_plan(self, factory, shorten):
        from unittest.mock import Mock
        from bids.services.rag.proposal import build_local_slide_plan
        def setup(prompt, model, schema):
            chain=Mock()
            chain.invoke.return_value=schema.model_validate({
                "edits":{"shape-0":"너무 긴 문구" * 10,"shape-1":"정상 문구"},"review_notes":[]})
            factory.chain=chain
            return chain
        factory.side_effect=setup
        def setup_short(prompt, model, schema):
            self.assertEqual(set(schema.model_fields), {"shape-0"})
            return Mock(invoke=Mock(return_value=schema.model_validate({"shape-0":["짧은 제목", "짧게", "제목"]})))
        shorten.side_effect=setup_short
        result=build_local_slide_plan({"slide_number":1,"title":"표지",
            "elements":[{"target":"shape-0","text":"[사업명]","max_chars":10},
                        {"target":"shape-1","text":"[본문]","max_chars":20}]},{})
        self.assertEqual(factory.chain.invoke.call_count,1)
        self.assertEqual(result.slide_changes[0].text_changes[0].revised_text,"짧은 제목")
        self.assertEqual(result.slide_changes[0].text_changes[1].revised_text,"정상 문구")

    @patch("bids.services.rag.proposal.structured_chain")
    def test_target_id_cannot_replace_visible_slide_text(self, factory):
        from unittest.mock import Mock
        from bids.services.rag.proposal import build_local_slide_plan
        factory.side_effect = lambda prompt, model, schema: Mock(invoke=Mock(
            return_value=schema.model_validate({'edits': {'shape-1': 'shape-1'}, 'review_notes': []})))
        slide = {'slide_number': 1, 'title': '표지', 'elements': [
            {'target': 'shape-1', 'text': '실제 사업명', 'max_chars': 30}]}
        for feedback in (False, True):
            with self.subTest(feedback=feedback), self.assertRaisesMessage(ValueError, '대상 ID'):
                build_local_slide_plan(slide, {'instruction': '제목을 유지하세요'}, feedback=feedback)

    @patch("bids.services.rag.proposal.structured_chain")
    def test_null_placeholder_is_flagged_but_static_text_can_stay(self, factory):
        from unittest.mock import Mock
        from bids.services.rag.proposal import build_local_slide_plan
        def setup(prompt, model, schema):
            if schema.__name__ == "RequiredSlideOutput":
                return Mock(invoke=Mock(return_value=schema.model_validate({
                    "edits":{"shape-0":"[회사명]"},"review_notes":[]})))
            return Mock(invoke=Mock(return_value=schema.model_validate({
                "edits":{"shape-0":"[회사명]","shape-1":None},"review_notes":[]})))
        factory.side_effect=setup
        slide={"slide_number":1,"title":"표지","elements":[
            {"target":"shape-0","text":"[회사명]"},{"target":"shape-1","text":"제안서","label":True}]}
        result=build_local_slide_plan(slide,{})
        self.assertEqual(len(result.slide_changes[0].text_changes),1)
        self.assertEqual(result.slide_changes[0].text_changes[0].revised_text,"확인 필요")
        self.assertTrue(any("shape-0" in note for note in result.final_review_items))
        slide["elements"][0]["text"]="회사 개요"
        slide["elements"][0]["label"]=True
        def keep_labels(prompt, model, schema):
            return Mock(invoke=Mock(return_value=schema.model_validate({
                "edits":{"shape-0":None,"shape-1":None},"review_notes":[]})))
        factory.side_effect=keep_labels
        result=build_local_slide_plan(slide,{})
        self.assertEqual(result.slide_changes[0].action,"REVIEW")
        self.assertEqual(result.slide_changes[0].text_changes,[])

    @patch("bids.services.rag.proposal.structured_chain")
    def test_new_body_cannot_silently_keep_template_but_feedback_can(self, factory):
        from unittest.mock import Mock
        from pydantic import ValidationError
        from bids.services.rag.proposal import build_local_slide_plan
        slide={"slide_number":1,"title":"사업명 제안서","elements":[
            {"target":"shape-0","text":"사업명 제안서"},
            {"target":"shape-1","text":"사업명 제안서","label":True}]}
        def fresh(prompt, model, schema):
            with self.assertRaises(ValidationError):
                schema.model_validate({"edits":{"shape-0":None,"shape-1":None},"review_notes":[]})
            text="사업명 제안서" if schema.__name__!='RequiredSlideOutput' else "교육 운영 제안"
            edits={"shape-0":text}
            if schema.__name__!='RequiredSlideOutput':
                edits['shape-1']=None
            return Mock(invoke=Mock(return_value=schema.model_validate({
                "edits":edits,"review_notes":[]})))
        factory.side_effect=fresh
        result=build_local_slide_plan(slide,{})
        self.assertEqual(result.slide_changes[0].text_changes[0].revised_text,"교육 운영 제안")
        self.assertEqual(result.slide_changes[0].text_changes[1].revised_text,"입찰 제안서")
        def keep(prompt, model, schema):
            return Mock(invoke=Mock(return_value=schema.model_validate({
                "edits":{"shape-0":None,"shape-1":None},"review_notes":[]})))
        factory.side_effect=keep
        result=build_local_slide_plan(slide,{'instruction':'다른 페이지 수정'},feedback=True)
        self.assertEqual(result.slide_changes[0].action,'REVIEW')

    @patch("bids.services.rag.proposal.structured_chain")
    def test_short_broken_model_text_is_refilled_without_touching_valid_text(self, factory):
        from unittest.mock import Mock
        from bids.services.rag.proposal import build_local_slide_plan
        def create(prompt,model,schema):
            edits={'shape-0':'교육 성과 확보}} [-] {','shape-1':'정상 문구'}
            if schema.__name__=='RequiredSlideOutput':
                self.assertEqual(set(schema.model_fields['edits'].annotation.model_fields),{'shape-0'})
                edits={'shape-0':'학습 성취도 확인'}
            return Mock(invoke=Mock(return_value=schema.model_validate({'edits':edits,'review_notes':[]})))
        factory.side_effect=create
        result=build_local_slide_plan({'slide_number':1,'title':'목표','elements':[
            {'target':'shape-0','text':'교육 목표'},{'target':'shape-1','text':'기존 문구'}]}, {})
        self.assertEqual([c.revised_text for c in result.slide_changes[0].text_changes],['학습 성취도 확인','정상 문구'])

    @patch("bids.services.rag.proposal.structured_chain")
    def test_spaced_or_renamed_placeholder_retries_only_unfilled_visual_fields(self,factory):
        from unittest.mock import Mock
        from bids.services.rag.proposal import build_local_slide_plan
        for replacement in ('[수료 기준]','[공고 요구사항]','기준 [수료 기준]'):
            with self.subTest(replacement=replacement):
                def create(prompt,model,schema):
                    if schema.__name__=='RequiredSlideOutput':
                        self.assertEqual(set(schema.model_fields['edits'].annotation.model_fields),{'shape-0'})
                        edits={'shape-0':'80%'}
                    else:edits={'shape-0':replacement,'shape-1':'작성 완료 문구'}
                    return Mock(invoke=Mock(return_value=schema.model_validate({'edits':edits,'review_notes':[]})))
                factory.side_effect=create
                result=build_local_slide_plan({'slide_number':10,'title':'출석 기준','elements':[
                    {'target':'shape-0','text':'[수료기준]','max_chars':20},
                    {'target':'shape-1','text':'출석률 기준','max_chars':30}]},{})
                self.assertEqual([r.revised_text for r in result.slide_changes[0].text_changes],['80%','작성 완료 문구'])

    @patch("bids.services.rag.proposal.structured_chain")
    def test_copied_placeholder_is_refilled_without_rewriting_other_targets(self, factory):
        from unittest.mock import Mock
        from bids.services.rag.proposal import build_local_slide_plan
        def setup(prompt, model, schema):
            if schema.__name__ == "RequiredSlideOutput":
                self.assertEqual(set(schema.model_fields["edits"].annotation.model_fields), {"shape-0"})
                edits = {"shape-0": "수강생 250명"}
            else:
                edits = {"shape-0": "[교육 대상]", "shape-1": "이미 작성한 내용"}
            return Mock(invoke=Mock(return_value=schema.model_validate({"edits": edits, "review_notes": []})))
        factory.side_effect = setup
        result = build_local_slide_plan({"slide_number": 1, "title": "운영 계획", "elements": [
            {"target": "shape-0", "text": "[교육 대상]"},
            {"target": "shape-1", "text": "기존 본문"},
        ]}, {})
        self.assertEqual([c.revised_text for c in result.slide_changes[0].text_changes],
                         ["수강생 250명", "이미 작성한 내용"])

    @patch("bids.services.proposal_text_fit.structured_chain")
    @patch("bids.services.rag.proposal.structured_chain")
    def test_persistently_oversized_text_fails_without_silent_skip(self, factory, shorten):
        from unittest.mock import Mock
        from bids.services.rag.proposal import build_local_slide_plan
        def setup(prompt, model, schema):
            chain=Mock(invoke=Mock(return_value=schema.model_validate({
                "edits":{"shape-0":"긴 문구" * 30},"review_notes":[]})))
            factory.chain=chain
            return chain
        factory.side_effect=setup
        def invalid_short(prompt, model, schema):
            def invalid(*args):
                return schema.model_validate({"shape-0":["긴 문구" * 30] * 3})
            return Mock(invoke=Mock(side_effect=invalid))
        shorten.side_effect=invalid_short
        with self.assertRaises(ValueError):
            build_local_slide_plan({"slide_number":1,"title":"표지",
                "elements":[{"target":"shape-0","text":"제목","max_chars":10}]},{})
        self.assertEqual(factory.chain.invoke.call_count,1)

    def test_explicit_page_preservation_limits_model_scope(self):
        from bids.services.rag.proposal import restrict_feedback_inventory
        inventory = [{"slide_number":i} for i in (1,2,3)]
        selected = restrict_feedback_inventory(inventory,
            "첫 페이지 제목 변경. 다른 페이지는 그대로 두세요.")
        self.assertEqual(selected, [inventory[0]])
        selected = restrict_feedback_inventory(inventory,
            "2페이지 제목 변경. 다른 슬라이드는 수정하지 마세요.")
        self.assertEqual(selected, [inventory[1]])
        with self.assertRaises(ValueError):
            restrict_feedback_inventory(inventory, "제목 변경. 다른 페이지는 그대로.")

    def test_unicode_chunks_preserve_every_character(self):
        text = "가나다ABC😀" * 100
        chunks = split_bytes(text, 101)
        self.assertEqual("".join(chunks), text)
        self.assertTrue(all(len(c.encode()) <= 101 for c in chunks))

    @patch.object(OllamaChatModel, "invoke", return_value=AIMessage(content="출처 1: 기간 30일."))
    def test_summary_reads_all_chunks_and_caches(self, invoke):
        with tempfile.TemporaryDirectory() as directory, override_settings(MEDIA_ROOT=directory):
            model = OllamaChatModel(model="qwen3:14b", num_ctx=32768)
            summarize_evidence("가" * 8000, 1500, model)
            self.assertEqual(invoke.call_count, 3)
            summarize_evidence("가" * 8000, 1500, model)
            self.assertEqual(invoke.call_count, 3)

    @patch("bids.services.local_context.summarize_evidence", return_value="요약 근거")
    def test_slide_targets_and_user_instruction_are_not_summarized(self, summarize):
        prompt = ChatPromptTemplate.from_template("{instruction}\n{slide_inventory}\n{bid_context}")
        values = {"instruction": "shape-2 수정", "slide_inventory": "shape-2 원문", "bid_context": "가"*10000}
        fitted = fit_inputs(prompt, values, OllamaChatModel(model="qwen3:14b",num_ctx=8192,num_predict=1000), Result)
        self.assertEqual(fitted["instruction"],values["instruction"])
        self.assertEqual(fitted["slide_inventory"],values["slide_inventory"])
        self.assertEqual(values["bid_context"],"가"*10000)

    @patch("bids.services.llm.requests.Session.post")
    @patch("bids.services.business_registration.cloud_client")
    def test_image_only_goes_to_local_vision(self, cloud, post):
        buffer=BytesIO()
        Image.new("RGB",(50,50),"white").save(buffer,format="PNG")
        post.return_value.json.return_value={"message":{"content":json.dumps({
            "company_name":"테스트","business_registration_number":None,
            "representative_name":None,"address":None})},"done_reason":"stop"}
        result=extract_business_registration(SimpleUploadedFile("sample.png",buffer.getvalue(),content_type="image/png"))
        self.assertEqual(result["company_name"],"테스트")
        self.assertIn("images",post.call_args.kwargs["json"]["messages"][0])
        cloud.assert_not_called()

    def test_search_results_parse_redirects(self):
        p=SearchParser()
        p.feed('<a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2F">자료</a>')
        self.assertEqual(p.items,[{"url":"https://example.com/","title":"자료"}])

    @patch.dict(os.environ,{"LOCAL_WEB_SEARCH":"disabled"})
    @patch("bids.services.web_references.requests.Session")
    def test_disabled_search_has_no_network(self, session):
        result,sources=search_public_references("웹 검색")
        self.assertEqual(sources,[])
        session.assert_not_called()
