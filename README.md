# BID3 — AI입찰비서

나라장터 공고 검색·추천, 회사 자료 관리, 문서 기반 AI 채팅·분석, 입찰 제안서 작성을 제공하는 프로젝트입니다.

Codex 또는 새 환경에서 같은 화면·기능·자산을 재현할 때는 [BID3 재현 요구사항](REQUIREMENTS.md)을 기준으로 작업하세요.

- 웹: Next.js 16 / React 19 / TypeScript
- 서버: Django 5.2 / Django REST Framework / SQLite
- 문서 검색: Chroma + OpenAI 임베딩 또는 API 호출 없는 로컬 키워드 검색
- AI: 기능별 OpenAI / Ollama 선택
- 출력: PPTX 제안서, PDF 미리보기, 정량평가 DOCX

평가항목별 작성 계획, 최종 본문 전체 AI 검수·1회 보완, 긴 작업의 상태 복원과 로컬 회귀 검증은 [제안서 작성·검수 검증](docs/PROPOSAL_QUALITY_VALIDATION.md)을 참고하세요.

현재 입찰 기능은 초안 작성·검수 보조 MVP입니다. 신규 생성은 선택한 사진·도식 양식 안에 수행 내용을 작성하고, 원문 조건·작성 계획·검수표는 별도 화면과 PDF에 보관합니다. 제출 전 원문 전체 대조·회사 증빙·서식·출력 검토가 필요합니다. 일반 발표자료 작업실의 이어 작성·편집 흐름은 별도로 검증합니다.

PC·모바일 브라우저에서 사용하는 웹 서비스이며 별도 Android/iOS 앱은 없습니다. 내장 브라우저에서 PDF가 비어 보이면 일반 미리보기 또는 전체 화면의 **미리보기 PDF 저장**으로 동일한 초안 PDF를 확인할 수 있습니다. 저장은 최종본 확정과 별개입니다. 최신 MVP 점검 범위와 남은 한계는 위 검증 문서의 **2026-10-18** 기록을 참고하세요.

## 설치된 노트북에서 실행 / 팀원 접속

[실행 명령과 같은 네트워크 공유 안내](docs/RUN_TEAM_LAN.md)를 참고하세요. `scripts/Start-Bid3.ps1`이 실행 중인 API 주소와 허용 출처를 설정합니다.

다른 네트워크의 학원 노트북에서 접속하려면 [Tailscale 사용 안내](docs/RUN_TAILSCALE.md)를 참고하세요. 개인 노트북의 웹·API·Ollama와 Tailscale 연결이 유지되어야 합니다.

선생님이 Tailscale 설치 없이 접속하는 **외부 시연**은 [공개 시연 실행 안내](docs/RUN_PUBLIC_DEMO.md)를 참고하세요. 첫 화면은 초대 암호 없이 열리며 회사 자료·작성 기능에는 BID3 로그인이 필요합니다. 개인용 주소와 별도의 Cloudflare 임시 HTTPS 주소를 사용하며 공유 연결을 재시작하면 주소가 바뀝니다.

## Windows에서 실행

Python 3.12, Node.js, Git을 설치합니다. PPTX 미리보기에는 PowerPoint 또는 LibreOffice가 필요합니다.

```powershell
git clone https://github.com/sangukaix/bid3.git
cd bid3\server
py -3.12 -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
# .env에 나라장터 API 키를 입력합니다. 기본 설정은 로컬 Gemma 전용입니다.
# Ollama에 gemma4:12b 설치 후 별도 터미널에서 다음 명령을 실행해 둡니다.
# 프로젝트 루트에서 powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Start-Bid3.ps1 -Service model
.\venv\Scripts\python.exe manage.py migrate
.\venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
```

다른 터미널:

```powershell
cd bid3\web
npm.cmd ci
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm.cmd run dev -- --port 3001
```

웹: http://localhost:3001\
API: http://127.0.0.1:8000/api/bids/

## PPT 양식 라이브러리

로그인 후 **PPT 양식** 메뉴에서 분야별 검색, 전체 페이지 미리보기, PPTX 다운로드와 기본 양식 선택을 할 수 있습니다. 교육·공사·IT·연구·행사·물품의 6개 분야에 각각 2종의 14쪽 양식과 교육 사진형 21쪽 양식을 제공하고, 기존 디자인 35종을 포함해 총 48종입니다. 분야마다 목차와 표·절차·일정·도식 구성이 다릅니다.

양식 원본은 `server/proposal_templates/library/`, 기존 디자인 제작 방법은 [템플릿 스튜디오](template_studio/README.md), 분야별 양식 제작 방법은 [분야별 템플릿 스튜디오](scripts/template-studio/README.md)에 있습니다. 회사 업로드 문서의 텍스트와 관련 시각 자료를 공통 양식에 반영하며 원본은 보존합니다. 원문 이미지 속 과거 수치와 현행 적용 범위는 별도 확인해야 합니다. 양식 선택과 다운로드에는 OpenAI API가 필요하지 않습니다.

## 일반 발표자료 작성

왼쪽 **발표자료 작성하기**에서 작업 중인 PPTX를 이어 쓰고, 유지 페이지를 잠그고, 지침·참고자료와 함께 Gemma4로 페이지를 작성할 수 있습니다. 입찰과 독립된 개인 작업실이며 OpenAI를 호출하지 않습니다. [사용법과 지원 범위](docs/PRESENTATION_STUDIO.md)를 참고하세요.

## 입찰 제안서 검수

제안서 작업 화면의 **공고 요구사항 · 최종 파일 대조**에서 공고 조건·평가 배점·출처와 실제 PPTX 답변 페이지를 확인할 수 있습니다. **최신 파일 대조**는 저장된 검수 인용을 확인하며 모델 호출이나 파일 수정이 없습니다. 기존 파일에 요구사항 목록이 없으면 미검수로 표시합니다. [서비스 비교·적용 내용과 다음 개선 단계](docs/PROPOSAL_BENCHMARK_20261009.md)를 참고하세요.

회사정보의 **회사 근거 보관함**에서는 회사 자료를 분석하고 원문 발췌와 비교해 항목별로 검토 완료·검토 대기·사용 제외를 저장합니다. 실적·인력·인증 증빙과 PDF도 회사정보 수정에서 등록할 수 있습니다. 검토자·검토일·선택한 유효기간을 기록하며, 제안서 회사 지식에는 검토 완료 상태로 유지되는 항목만 포함합니다. 기존 추출 자료는 검토 대기에서 시작합니다. 업데이트 후 `server/venv/Scripts/python.exe server/manage.py migrate`가 필요합니다. 자세한 적용 범위는 위 비교 기록의 회사 근거 보관함 항목을 참고하세요.

## 검사

제안서의 **제출 전 점검**에서는 현재 파일의 미검수·미완성·출력 문제와 별도 서류·가격 확인 사항을 모아 보고, **검수 기록 내려받기**로 그 시점의 출처·인용·파일 해시를 JSON으로 저장합니다. AI 호출이나 파일 수정 없이 작동하며 제출 자격이나 최종 제출을 승인하지 않습니다.

```powershell
cd server
.\venv\Scripts\python.exe manage.py check
.\venv\Scripts\python.exe manage.py migrate --check
.\venv\Scripts\python.exe manage.py makemigrations --check --dry-run
.\venv\Scripts\python.exe manage.py test --noinput
.\venv\Scripts\python.exe manage.py repair_local_data
```

`web`에서는 `npm.cmd run lint`, `node --experimental-strip-types --test tests/*.test.mjs`, `npm.cmd run build`를 실행합니다. 최초 빌드에는 Google Fonts 다운로드를 위한 인터넷 연결이 필요합니다.

## PC 이전

Git에는 코드·기본 템플릿·문서만 올립니다. `.env`, 회원/회사 DB, 업로드 자료, 생성 제안서, 검색 인덱스, 모델 가중치, 가상환경은 포함하지 않습니다.

기존 데이터를 옮기려면 Django를 종료하고 `server/db.sqlite3`, `server/media`, `server/chroma_db`를 함께 복사합니다. API 키는 별도 전달하고 가상환경은 새 PC에서 다시 생성합니다. 기존 DB를 옮겼다면 재가입이나 회사정보 재입력이 필요하지 않습니다.

원문 참조는 `media://...` 형식으로 저장하여 현재 PC의 MEDIA_ROOT 기준으로 읽습니다. 과거 `.../server/media/...` 절대 경로도 해석합니다.

```powershell
# Django를 종료한 상태에서 실행합니다.
cd server
.\venv\Scripts\python.exe manage.py repair_local_data
.\venv\Scripts\python.exe manage.py repair_local_data --apply
```

`--apply`는 루트 `.backups/`에 DB·업로드 자료·전체 인덱스를 먼저 복사한 뒤, 복사본에서 복구 가능한 FTS 인덱스와 문서 참조를 수정합니다. 임베딩 API는 호출하지 않습니다. 백업은 Git에 올라가지 않습니다.

## 모델과 후속 개발

- [실제 공고 로컬 생성 검증과 남은 품질 문제](docs/LOCAL_AI_VALIDATION_2026-09-25.md)
- [PC·프로젝트별 모델 설정](docs/LLM_SETUP.md)
- [로컬 AI 전환 점검 및 한계](docs/LOCAL_AI_2026-09-10.md)
- [30장 템플릿 후속 점검](docs/LOCAL_AI_2026-09-11.md)
- [회사 주장 근거 검토](docs/COMPANY_CLAIM_REVIEW.md)
- [관리자 AI 유지보수](docs/MAINTENANCE.md)
- [이전 점검 보고서](docs/LOCAL_CHECK_2026-09-09.md)
- [복구·개발 진행 기록](docs/FOLLOWUP_2026-09-09.md)
- [기존 기능·품질 TODO](docs/TODO.md)

장시간 제안서 생성·전체 검수는 DB에 기록된 별도 로컬 프로세스로 실행하고 재접속 시 진행 상태를 복원합니다. 생성 시 나라장터의 현재 첨부 목록과 공고 차수를 대조하며, 누락·읽기 실패 기록을 유지합니다. 분산 작업 큐나 인터넷 공개 운영 설정은 아닙니다. 실제 제출에는 최신 정정공고·회사 증빙·별도 서식·가격·출력물의 담당자 검토가 필요합니다.

최종본 다운로드에서 PPTX 편집본 또는 A4 PDF(가로·세로)를 선택할 수 있습니다. PDF는 원본 슬라이드 비율을 유지해 A4 안에 배치하므로, 특히 세로로 변환할 때 글자 크기를 확인해야 합니다. 공고가 정성제안서·발표자료·증빙 등 별도 파일을 요구하면 각각 준비해야 하며 한 파일을 자동으로 제출 묶음으로 나누지는 않습니다.
