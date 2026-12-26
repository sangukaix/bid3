# AI입찰비서(BID3) 재현 요구사항

AI입찰비서는 나라장터 공고를 찾고, 제안요청서와 회사 자료를 연결해 입찰 제안서 초안을 작성·검수하는 한국어 웹 서비스다. 별도의 발표자료 작업실에서는 입찰과 관계없이 기존 PPTX를 이어서 작성하거나 새 발표자료를 만든다. 주요 사용자는 기업 입찰 담당자, 발표자료 작성자, 모델을 관리하는 운영자다.

## 1. 재현 기준

- 이 문서가 들어 있는 [BID3 저장소](https://github.com/sangukaix/bid3)의 같은 커밋을 기준으로 한다. 이미 구현된 코드, CSS, 템플릿, 미디어, 마이그레이션과 테스트를 함께 가져온다. 파일과 화면의 세부 동작은 해당 커밋의 구현을 기준으로 확인한다.
- 기본 재현 대상은 데스크톱과 모바일 브라우저에서 동작하는 웹과 API다. 개발 기준 주소는 웹 `http://localhost:3001/mainPage`, API `http://127.0.0.1:8000`이다. 외부 접속 주소는 실행 환경에 따라 정해진다.
- 기능·레이아웃·번들 템플릿 및 시연 자산을 동일하게 재현한다. 회사 데이터와 실행 결과까지 비교하려면 사용 권한이 있는 동일한 입력, 모델 태그와 실제 설치 버전, 글꼴, Office 변환기와 출력 옵션을 준비한다. 공고 최신 데이터와 LLM 생성 문구는 실행 시점과 환경에 따라 달라질 수 있다.
- 기존 설치본에서 이어서 작업할 때는 [AGENTS.md](AGENTS.md)와 [mustrule260910.md](mustrule260910.md)를 적용한다. 사용자 DB와 자료를 유지하고 변경하는 화면 또는 기능에 맞춰 회귀 검증한다.

## 2. 설치와 실행

| 구성 | 재현에 필요한 항목 |
| --- | --- |
| 웹 | Next.js 16.4.6, React 19.2.4, TypeScript, Tailwind CSS 4 및 CSS Modules. 확인 환경은 Node.js 24.18.1, npm 11.16.0이다. `npm ci`로 [잠금 파일](web/package-lock.json)을 사용한다. |
| API와 데이터 | Python 3.12, Django 5.2, Django REST Framework, SQLite. 확인 환경은 Python 3.12.14다. [고정 의존성](server/requirements.txt)을 설치하고 마이그레이션을 적용한다. |
| 로컬 AI | Ollama와 `gemma4:12b`를 API 호스트에 설치한다. 설치 모델은 `ollama list`로 확인한다. 모델 구동에 필요한 메모리는 별도로 확보한다. |
| 파일과 미리보기 | PPTX는 python-pptx와 OOXML 처리, PDF는 PowerPoint 또는 LibreOffice로 변환하고 PDFium으로 페이지를 렌더링한다. 정량평가 DOCX는 python-docx를 사용한다. 한글과 기존 템플릿의 글꼴을 설치하면 원본과 가까운 줄바꿈을 재현할 수 있다. |
| 외부 연결 | 실시간 나라장터 공고·첨부에는 유효한 `G2B_API_KEY`와 인터넷 연결이 필요하다. 사용자가 요청한 공개 URL 읽기와 공개 검색에도 네트워크가 필요하다. 초기 패키지·모델·웹 글꼴 설치 시 인터넷을 사용한다. |

Windows PowerShell에서 새 작업 폴더에 다음과 같이 설치한다.

```powershell
git clone https://github.com/sangukaix/bid3.git
Set-Location bid3\server
py -3.12 -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
if (-not (Test-Path -LiteralPath .env)) { Copy-Item .env.example .env }
.\venv\Scripts\python.exe manage.py migrate
Set-Location ..\web
npm.cmd ci
if (-not (Test-Path -LiteralPath .env.local)) { Copy-Item .env.example .env.local }
```

Ollama를 실행하고 `ollama pull gemma4:12b`로 모델을 준비한다. `server/.env`에 나라장터 키를 넣고 아래 명령을 **저장소 루트 기준으로 각각의 PowerShell 창**에서 실행한다.

```powershell
.\scripts\Start-Bid3.ps1 -Service model
```

```powershell
.\scripts\Start-Bid3.ps1 -Service api
```

```powershell
.\scripts\Start-Bid3.ps1 -Service web
```

첫 실행은 웹에서 새 계정을 가입해 확인한다. 유지보수를 시험할 경우 서버에서 `manage.py createsuperuser`로 전용 관리자 계정을 만든다. 공고 데이터가 빈 환경에서는 키를 설정한 후 공고 목록의 갱신 기능이나 `manage.py sync_bids`로 수집한다.

- 설정의 안전한 시작점은 [서버 예시](server/.env.example)와 [웹 예시](web/.env.example)다. 브라우저는 웹과 같은 출처의 `/api`를 호출하고 Next가 Django로 전달한다. 별도 API 구성에서만 direct 모드를 쓴다. [웹 프록시 설정](web/next.config.ts) · [웹 API 주소](web/lib/api.ts)
- 같은 네트워크의 다른 PC에서는 호스트 IP로 접속한다. 사설 원격 접속은 Tailscale을 사용할 수 있다. 외부 시연용 웹과 API는 별도의 로컬 포트 3002와 8002에서 실행하며 Waitress, 초대 암호, 별도 시연 DB와 업로드 폴더를 기본으로 사용한다. [팀 LAN](docs/RUN_TEAM_LAN.md) · [Tailscale](docs/RUN_TAILSCALE.md) · [외부 시연](docs/RUN_PUBLIC_DEMO.md)
- Git에서 복원하는 것은 소스와 공개 자산이다. 기존 계정·업로드·작업물을 옮길 때는 서버를 정상 종료한 상태에서 권한이 있는 담당자가 `server/db.sqlite3`, `server/media/`, 필요 시 `server/chroma_db/`를 별도로 복사한다. API 키와 비공개 실행 설정은 별도로 넣는다. 새 PC에 venv와 모델을 다시 설치하고 이전 경로 참조를 점검한다. [PC 이전](README.md#pc-이전)

## 3. 화면과 동작

| 화면 | 재현할 동작 |
| --- | --- |
| `/`, `/mainPage` | 처음 들어오면 홈으로 이동한다. 서비스명은 **AI입찰비서**다. 본문 제목과 작업 버튼, 시연 영상, 작업 과정, 두 작업실과 FAQ를 표시한다. |
| `/login`, `/signup`, `/dashBoard` | 가입·로그인·로그아웃을 지원한다. 로그인 전후 동일한 대시보드 틀과 메뉴를 제공하고, 계정이 필요한 화면에서는 해당 위치에 로그인 안내를 표시한다. |
| `/dashBoard/bidList`, `/dashBoard/recommendedBid` | 공고 종류, 검색·기간 등 화면 필터, 상세 정보·첨부 원문으로 이동, 회원별 저장과 추천을 제공한다. 저장·추천은 계정과 회사 정보를 사용한다. |
| `/dashBoard/myCompanyInfo` | 회사 기본정보, 등록 상태, 참가 자격·실적, 회사 자료, 희망 입찰 조건을 관리한다. 회사 근거 보관함은 제목 행에서 필요할 때 펼쳐 원문과 증빙 검토 기록을 확인한다. |
| `/dashBoard/matchBid`, `/dashBoard/matchBid/[bidNtceNo]`, `/dashBoard/matchBid/analysis`, `/bidChat` | 저장한 공고에서 제안서 프로젝트를 만들고 요구사항·AI 분석, 첨부와 출처, 유사 제안서, 양식 선택, 생성 진행 상태, 편집, 검수, 다운로드를 연결한다. |
| `/dashBoard/templates` | 분야·양식별 필터, 슬라이드 미리보기, PPTX 다운로드, 기본 양식 선택을 제공한다. |
| `/dashBoard/presentations`, `/dashBoard/presentations/[id]` | 일반 발표자료를 등록하고, 원본을 기준으로 만든 작업본을 한 페이지씩 선택·편집한다. 자체 자료·AI 대화·검수·버전·내 양식을 보관한다. |
| `/dashBoard/trash` | 제안서 프로젝트를 보관했다가 복원하거나 영구 삭제할 수 있다. |
| `/dashBoard/myInfo` | 요금제와 결제 준비 상태를 표시하는 안내 화면이다. 결제와 카드 등록 동작은 연결 준비 상태로 표시한다. |
| `/maintenance` | 관리자 전용 작업별 모델·Provider 설정 및 연결 상태 화면이다. 서버 권한 검사도 유지한다. |

라우트와 공통 화면의 기준은 [Next 라우트](web/app), [대시보드 레이아웃](web/app/dashBoard/layout.tsx), [사이드바](web/components/layout/Sidebar.tsx), [API 라우트](server/config/urls.py)다. 회사 문서·제안서·발표자료 접근은 서버 인증과 소유자 범위에 맞춰 검사한다.

### 현재 홈의 시각 기준

- 흰 배경 위에 제목 **나라장터 제안서 자동 입찰 서비스**와 **입찰공고 찾아보기**, **발표자료 작성하기**를 왼쪽에 놓고 시연 영상은 오른쪽에 놓는다. 넓은 화면에서 콘텐츠 최대 너비는 1120px이다. 720px 이하에서는 제목·버튼, 영상 순서로 세로 배치한다.
- 홈의 개별 작업 버튼, 절차, 작업실과 FAQ 항목은 연한 회색 카드다. 배경은 흰색, 카드 `#f4f4f4`, 주요 글자 `#262626`, 카드 경계선 `#e1e1e1`이다. 주황색 `#ab491b`는 일부 링크 화살표에 사용한다. 카드 여백, 제목 크기와 반응형 수치는 CSS를 사용한다. [홈 구조](web/app/mainPage/page.tsx) · [홈 스타일](web/app/mainPage/home.module.css)
- 홈은 화면 단독 31초 소개 영상, 포스터와 한국어 자막을 사용한다. 사용자가 재생을 시작하면 기본 음소거이며, 스피커 버튼으로 음성을 켤 수 있다. 재생 위치, 처음부터 보기, 내려받기는 플레이어의 기존 동작을 유지한다. [플레이어](web/features/product-demo/ProductDemo.tsx) · [스토리보드](web/features/product-demo/storyboard.json) · [영상과 검증 메타데이터](web/public/product-demo)
- 대시보드는 공통 상단바·사이드바와 밝은 중립 표면을 공유한다. 회사정보의 진행 표시와 기본정보, 증빙, 희망 입찰 조건은 기존 구성으로 재현한다. 회사 근거 보관함은 펼쳤을 때만 상세 목록을 보여준다. [공통 색과 스타일](web/app/globals.css) · [회사 프로필](web/components/companyForm/CompanyProfile.tsx) · [회사 근거 보관함](web/components/companyForm/CompanyEvidenceLibrary.tsx)

## 4. 입찰 제안서 기능

1. 공고를 수집·조회하고 공고번호와 차수, 최신 첨부 목록, 원문을 확인한다. 읽기에 실패하거나 누락된 문서는 상태에 기록한다. 공고 변경 시 예전 분석을 최신 공고의 근거로 표시하지 않도록 차수와 자료를 대조한다. [나라장터 수집](server/bids/services/g2b_api.py) · [첨부 목록](server/bids/services/get_bid_attachments.py) · [첨부 처리](server/bids/services/rag/prepare_docs_for_ai.py)
2. 원문에서 참가 조건·필수 과업·평가 항목·서식 등 요구사항을 추출하고 원문 발췌, 출처 및 확인 상태를 보존한다. 회사 자료와 프로젝트별 유사 제안서를 분리해 읽고, 검색으로 관련 근거를 고른다. 회사 근거는 원문 대조와 검토 완료·검토 대기·사용 제외·만료 상태를 유지한다. 검토 완료 근거와 확인되지 않은 회사 주장을 구분한다. [요구사항 추출](server/bids/services/rag/document_requirements.py) · [회사 지식](server/bids/services/company_knowledge.py) · [근거 검토와 API](server/bids/company_evidence_views.py)
3. 공고 요구사항과 회사 근거를 양식과 연결해 페이지별 작성 계획과 초안을 만든다. 선택한 양식의 사진·도식·인포그래픽을 활용해 PPTX를 만든다. 사업 분야별 목차와 도식 구조가 다른 교육·공사·IT·연구·행사·물품 양식, 교육 사진형 21쪽과 기존 디자인을 포함해 현재 카탈로그는 48종이다. 각 양식의 PPTX, 메타데이터와 프리뷰 파일을 함께 가져온다. [작성 계획](server/bids/services/proposal_planning.py) · [생성 파이프라인](server/bids/services/rag/proposal.py) · [양식 규칙](server/config/settings.py) · [양식 라이브러리](server/proposal_templates)
4. 생성과 전체 검수는 DB에 작업 상태를 남기는 로컬 워커로 실행한다. 완료 전에도 진행을 조회하고 새로고침 후 이어서 확인할 수 있다. 미리보기에서 실제 PPTX를 변환한 PDF 또는 페이지 이미지를 확인하고 선택한 내용을 수정한다. [작업 상태](server/bids/services/proposal_tasks.py) · [제안서 화면](web/components/proposal/ProposalWorkspace.tsx) · [미리보기 변환](server/bids/services/proposal_preview.py) · [브라우저 페이지 미리보기](web/components/proposal/ProposalSlidesPreview.tsx)
5. 실제 출력과 원문을 대조해 답변 페이지·발췌·근거·검토 필요를 저장한다. 제출 전 점검, 별도 검수표 PDF, 대조 기록 JSON은 본문과 구분한다. 정량평가 DOCX와 확정 후 PPTX·A4 PDF(가로/세로) 다운로드 흐름을 확인한다. 담당자가 최신 공고·자격·증빙·서식·가격과 최종 파일을 대조하고 제출 여부를 판단한다. [출력 검사](server/bids/services/proposal_output_review.py) · [전체 검수](server/bids/services/proposal_final_review.py) · [제출 전 점검](server/bids/services/proposal_submission_check.py) · [검수표 PDF](server/bids/services/proposal_review_pdf.py) · [정량평가 DOCX](server/bids/services/quantitative_docx.py)

요구사항 레지스터, 회사 지식, 유효한 구조화 로컬 응답과 미리보기 PDF의 재사용 조건을 유지한다. 입력 첨부, 모델·스키마, 원문 또는 출력 파일이 바뀌면 해당 캐시의 유효성을 다시 확인한다. 검수 과정은 파일에 실제로 존재하는 문구와 출처를 기준으로 하고 검수하지 못한 항목을 확인 필요로 표시한다. [제안서 작성·검수 기록](docs/PROPOSAL_QUALITY_VALIDATION.md)

## 5. 일반 발표자료 작업실

1. 빈 발표자료, 기본 디자인, 저장된 개인 양식 또는 사용자의 PPTX로 시작한다. 업로드한 원본을 첫 버전으로 보존한다. 사용자가 유지할 페이지를 고르고 잠그며, 선택한 디자인을 기존 페이지와 새 페이지에 사용할 수 있다.
2. 지침은 선택 사항이다. 상단의 참고 URL, 참고자료 업로드와 이미지 업로드를 통해 자료를 더하고 텍스트 지침도 직접 입력할 수 있다. 관리자에 한해 서버의 허용된 로컬 파일·폴더를 참고자료로 읽는다. 다른 PC의 파일은 브라우저에서 업로드한다.
3. Gemma와 방향을 논의하거나 현재 페이지 수정, 이어 쓰기, 잠금 해제 페이지 작성 범위를 선택한다. 조건이 불명확하면 질문을 표시하고, 사용자가 작성안을 확인해 적용할 때 새 버전을 저장한다. 선택·허용된 참고자료 범위를 유지한다.
4. 스크롤로 전체 슬라이드를 보고 왼쪽 번호로 페이지를 선택한다. 페이지 직접 편집, 이미지 배치, 작성 검수, 이전 버전 복원, PPTX 다운로드, 개인 양식 재사용을 제공한다. 실제 PPTX에서 잠금 페이지의 본문·관계와 비대상 요소를 보존한다.
5. 참고 범위, 자료·페이지 제한, 미리보기 지원 여부와 현재 처리 상태를 화면에 표시한다. 해당 프로젝트의 사용자·권한·자료가 입찰 작업 공간과 섞이지 않도록 한다. [사용법과 편집 범위](docs/PRESENTATION_STUDIO.md) · [발표자료 화면](web/features/presentation-studio) · [워크플로와 API](server/presentation_studio)

## 6. 모델 및 데이터 설정

- 설치 예시의 기본값은 `BID3_FORCE_LOCAL_AI=1`, `AI_MODE=local`, `RAG_SEARCH_MODE=keyword`, `OLLAMA_BASE_URL=http://127.0.0.1:11435`다. `LOCAL_LLM_MODEL`, `CHAT_LOCAL_MODEL`, `LOCAL_VISION_MODEL`, `PRESENTATION_LOCAL_MODEL`은 `gemma4:12b`로 시작한다. 개인 노트북에서 읽기 전용으로 확인한 현재 라우팅은 입찰 텍스트·비전과 발표자료 모두 Ollama의 이 모델이다.
- 로컬 모드는 OpenAI 생성·임베딩 호출을 차단하고 키워드 검색을 사용한다. 회사 문서 검색 키워드와 원문 출처를 보존한다. 공고 갱신·사용자가 지정한 공개 URL의 조회는 AI 호출과 별도로 동작한다. 로컬 호출 실패를 OpenAI로 자동 전송하지 않는다. [모델 선택 코드](server/bids/services/llm.py) · [키워드 검색](server/bids/services/rag/keyword_store.py)
- 관리자는 채팅, 공고 분석, 회사 지식, 요구사항, 제안서, 정량서식, 회사 근거 검토, 사업자등록증 텍스트/이미지의 모델을 작업별로 선택한다. 저장된 로컬 라우팅 설정이 해당 입찰 작업의 `.env` 값보다 우선한다. 발표자료 모델은 서버의 `PRESENTATION_LOCAL_MODEL`에 따른다. 다른 PC에서 같은 라우팅을 쓰려면 그 PC의 설정도 맞춘다. [유지보수 규칙](docs/MAINTENANCE.md) · [라우팅 구현](server/maintenance/routing.py) · [발표자료 모델 선택](server/presentation_studio/ai.py)
- 이 PC와 동료 시연에는 로컬 전용 잠금이 적용되어 관리자도 `hybrid`를 활성화할 수 없다. Ollama에 `qwen3:14b` 등 다른 태그가 공존할 수 있으며, 요청에 지정된 태그가 실제 사용된다. 벡터 Chroma 검색은 허용된 OpenAI 임베딩 환경을 별도로 구성할 때 사용한다. [환경과 LLM 설정](docs/LLM_SETUP.md)

## 7. 재현 완료 확인

| 확인할 시나리오 | 합격 기준 |
| --- | --- |
| 설치·접속 | 새 경로에서 의존성 설치와 마이그레이션이 완료된다. 홈, 공고 목록과 번들 자산이 열린다. 실시간 수집 키가 있는 환경에서 나라장터 공고를 받고 원문을 확인한다. |
| 홈 UI·미디어 | PC에서는 왼쪽 버튼과 오른쪽 영상, 좁은 화면에서는 세로 배치가 보인다. 회색 개별 카드, 작은 주황색 링크, 접고 펴는 FAQ를 확인한다. 영상과 자막이 로드되고 처음에는 음소거이며 사용자 조작으로 소리를 켤 수 있다. |
| 권한·회사 | 비로그인 화면에 공통 메뉴와 로그인 안내가 보인다. 로그인 후 해당 계정의 자료를 등록하고 원문·근거 보관함을 확인한다. 두 번째 계정으로 첫 계정의 문서·출력물을 볼 수 없는지 확인한다. |
| 제안서 한 건 | 공개 공고, 권한 있는 테스트 회사 자료, 분야별 양식으로 요구사항·근거부터 PPTX까지 한 사례를 연결한다. 진행 복원, 페이지 미리보기, 검수 결과와 파일, DOCX 및 PDF를 실제 열어 확인한다. 미검수나 누락은 검토 필요로 표시한다. |
| 발표자료 한 건 | 테스트 PPTX의 유지 페이지를 선택하고 참고자료를 연결해 Gemma의 질문과 작성안 적용을 확인한다. 한 페이지를 수정하고 잠긴 페이지의 원본과 수정본을 비교한다. 개인 양식 저장과 PPTX 내려받기를 확인한다. |
| 모델 | OpenAI 키 없이 로컬 경로로 요청이 들어간다. 설정·모델 목록과 실제 요청에서 선택 태그를 확인한다. 관리자 페이지의 조회·저장은 관리자 인증과 함께 확인한다. |

PowerShell에서 저장소 루트를 기준으로 API와 웹 회귀 검사를 실행한다.

```powershell
.\server\venv\Scripts\python.exe server\manage.py check
.\server\venv\Scripts\python.exe server\manage.py migrate --check
.\server\venv\Scripts\python.exe server\manage.py test --noinput
Set-Location web
npm.cmd run lint
npm.cmd run test:demo-access
npm.cmd run build
```

기본 브라우저 검증은 공개 홈과 로컬 샘플로 진행한다. 실시간 나라장터 호출, 실제 Gemma 출력, PDF 변환과 다른 PC 접속은 각각의 환경과 입력을 갖춘 뒤 실동작 여부를 기록한다. 실제 생성 결과와 검수 기록은 계정 소유자의 테스트 영역에 보관한다. 정량 지표에는 측정 조건과 실제 확인한 범위를 함께 적는다.

이 스냅샷은 개인 노트북에서 Django 테스트 438개, 웹 ESLint·시연 접근 테스트, TypeScript·웹 프로덕션 빌드, 영상 전체 디코딩 및 홈 기본 음소거를 확인했다. 빌드는 Next.js 16.4.1의 보안 업데이트 안내로 첫 실행이 종료된 뒤 재실행에서 완료됐다. 이번 확인은 기존 설치 환경에서 진행했으며, 새 PC 설치와 외부 서비스 연동은 인수 조건에 따라 확인한다.

## 8. Git에 포함할 범위

- 프론트·API·마이그레이션·테스트, 의존성 및 예시 설정, 프로젝트 문서, 번들 양식과 공개용 가상 시연 자료.
- 회사·회원 데이터, 업로드 원본, 생성 제안서, 실제 `.env`와 토큰, 로컬 라우팅 설정, 검색 인덱스, 모델 가중치, 가상환경, `node_modules`, 빌드와 캐시는 별도 로컬 영역에 둔다. [Git 제외 규칙](.gitignore)
- 시연은 가상 회사 자료와 공개 공고를 사용한다. 기존 영상으로 같은 홈을 재현할 수 있다. 신규 영상 제작 시 스토리보드·캡처·음성·포스터·자막·검증 메타데이터를 함께 확인한다. [영상 수정 절차](docs/PRODUCT_DEMO.md)

## Codex에 전달할 요청

> https://github.com/sangukaix/bid3 저장소에서 REQUIREMENTS.md가 들어 있는 커밋을 체크아웃해 줘. REQUIREMENTS.md, README.md, AGENTS.md를 읽고 현재 AI입찰비서 웹과 API를 동일한 기능·화면·양식·영상 자산으로 실행해 줘. 기존 코드를 우선 사용하고, 새로운 PC에서는 예시 환경 설정과 로컬 Gemma로 시작해 줘. 공고·회사 근거·제안서·발표자료·모델 관리의 인수 조건을 테스트하고, 실제 키·회사 자료·Office가 필요한 확인 항목은 실행 결과와 함께 구분해 줘.
