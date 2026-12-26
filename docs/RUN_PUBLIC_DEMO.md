# 초대받은 동료에게 AI입찰비서 공유하기

기본값은 초대 암호와 별도 데이터 폴더를 사용하는 동료용 시연입니다. 동료는 다른 네트워크에서도 접속할 수 있습니다. 첫 화면에서 초대 암호를 입력한 뒤 회사 자료·제안서·발표자료 작업에 사용할 계정으로 로그인합니다.

동료용 요청 경로는 **Cloudflare HTTPS → 127.0.0.1:3002 → 127.0.0.1:8002**입니다. Django는 Waitress로 실행하고 DEBUG를 끕니다. 3001/8000의 개인 계정·DB·업로드를 복사하지 않습니다. 공개 실행 스크립트는 로컬 AI 전용 잠금을 강제합니다. 과거 공유 DB 구성은 명시적으로 `-SharedData`를 지정할 때만 작동하며 동료 시연에 사용하지 않습니다.

Quick Tunnel은 계정·도메인 없이 사용하는 **임시 개발·시연 연결**이다. 프로세스가 종료되면 주소가 끊기고 다시 만들면 주소가 바뀐다. 상시 운영 보장은 없다. [Cloudflare 공식 안내](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)를 참고한다. 고정 주소·정식 운영용 배포는 별도 작업이다.

## 준비

프로젝트 루트에서 작업한다. `cloudflared.exe`가 PATH에 있어야 한다. 이 노트북에서는 이미 설치된 Cloudflare 프로그램을 사용했다. 새 PC라면 공식 설치 안내를 따른다.

```powershell
cd D:\pp2026\bid3
.\server\venv\Scripts\python.exe -m pip install -r .\server\requirements.txt
```

최초 실행은 `.local/colleague-demo/access.json`에 임의의 초대 암호·세션 서명 키·공개 API용 Django secret을 생성한다. 현재 Windows 사용자와 SYSTEM만 접근하도록 폴더 권한을 제한한다. 기존 `.env`는 덮어쓰지 않는다. 해당 파일과 안내문은 Git·ZIP·공개 자료에 넣지 않는다. 실행 스크립트는 Windows PowerShell 5.1의 한글 처리를 위해 UTF-8 BOM으로 저장한다.

## 회사 원본을 분리한 동료용 시연

별도 옵션 없이 실행하거나 `-Colleague`로 명시하면 동료용 구성으로 실행한다. 별도 초대 암호를 항상 사용하며, `.local/colleague-demo/data`에 처음부터 새 DB, 업로드 폴더, 공고 검색 인덱스와 모델 라우팅을 사용한다. 시연 API가 이 DB에만 마이그레이션한다. 첫 접속용 일반 계정은 시연 웹에서 가입하거나 시연 DB를 대상으로 생성한다. 개인 계정, DB, 업로드 원본을 복사하지 않는다.

별도 디스크를 사용할 때는 API 실행에 `-DataDirectory`로 새 전용 데이터 폴더를, 웹 빌드·실행에 `-WebDirectory`로 설치한 웹 소스 폴더를 지정한다. 이 경우 데이터 폴더는 Windows 계정에서 접근을 제한한다. 반복해서 사용한다면 비공개 access.json의 `data_directory`와 `web_directory`에 각각 절대 경로를 저장할 수 있다. 명령줄 경로가 우선한다. 다른 디스크의 웹 소스를 사용하는 경우 수정된 파일을 해당 웹 폴더에도 반영한 후 빌드한다.

이 노트북의 BID3 전용 모델은 별도 PowerShell에서 `.\scripts\Start-Bid3.ps1 -Service model`로 실행한다. `127.0.0.1:11435`에서 Ollama 클라우드 기능을 끄고 모델 파일은 기존 설치를 사용한다. 서버 `.env`의 `OLLAMA_BASE_URL`, 로컬 모델 태그와 발표자료 모델을 맞춘다. 동료용 API 및 `BID3_FORCE_LOCAL_AI=1`로 실행한 API는 관리 화면에서도 OpenAI 모드로 변경할 수 없다.

## 실행 순서

전용 모델 터미널 외에 **터미널 3개**를 사용한다. 터널을 시작하기 전에 3002/8002 포트를 비워 둔다. 기존 공개 시연이 실행 중이면 중복 실행하지 않는다.

첫 번째 터미널 — 새 임시 HTTPS 주소가 표시될 때까지 기다린다.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Start-Bid3PublicDemo.ps1 -Service tunnel
```

처음 준비하거나 웹 코드가 바뀌었을 때만 별도 터미널에서 빌드한다.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Start-Bid3PublicDemo.ps1 -Service build
```

개인용 `.next`를 건드리지 않고 `.next-public-demo`를 만든다. 공개용 빌드는 런타임 공개 플래그를 빠뜨려도 암호·서명 키 설정이 없으면 503으로 닫힌다. 일반 개인용 빌드는 기본적으로 초대 기능을 켜지 않는다.

두 번째 터미널 — 공개 API:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Start-Bid3PublicDemo.ps1 -Service api
```

세 번째 터미널 — 공개 웹:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Start-Bid3PublicDemo.ps1 -Service web
```

API·웹 시작 시 프로젝트 전용 터널 로그에서 새 HTTPS 주소를 읽어 현재 origin과 안내문을 갱신한다. 터널을 다시 시작해 주소가 바뀌면 **공개 API와 웹도 다시 실행**한다. 다른 프로젝트의 cloudflared 프로세스·사용자 설정은 변경하지 않는다.

## 동료에게 전달

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Start-Bid3PublicDemo.ps1 -Service info
```

`.local/colleague-demo/선생님_접속안내.txt`에서 새 주소를 확인한다. 초대받은 동료에게만 주소와 초대 암호를 전달하고 서명 키나 access.json 전체를 전달하지 않는다. 주소는 마지막으로 생성된 값이며 실행 여부는 브라우저에서 다시 확인한다.

1. 동료는 주소를 열고 초대 암호를 입력한다.
2. 시연용 계정으로 로그인하거나 별도 계정을 만든다. 같은 시연 계정으로 로그인하면 같은 작업물이 보인다.
3. 동료가 제출용 원본 대신 시연 가능한 파일을 사용하도록 안내한다.

초대 접속은 Secure·HttpOnly·SameSite=Strict 서명 쿠키로 8시간 유지하며 틀린 암호는 1분 10회 실패로 제한한다.

공개 API는 `BID3_PUBLIC_WEB=1`로 실행한다. 로그인은 사용자명당 1분 8회·전체 1분 60회, 회원가입은 전체 1시간 10회로 제한한다. 위조 가능한 전달 IP를 제한 키로 사용하지 않는다. 새 비밀번호는 Django의 최소 8자·흔한 비밀번호·숫자 전용 검사를 통과해야 한다. 기존 계정 비밀번호는 변경하지 않는다. 카운터는 단일 프로세스 메모리 기준이며, 소수의 시연 접속을 위한 구성이다.

노트북 절전·종료 또는 터널/웹/API 종료 시 접속·작업이 중단된다. **재부팅 후 자동 시작을 등록한 것은 아니므로 위 실행 순서를 다시 진행한다.** 여러 사람이 생성하면 같은 로컬 GPU를 공유한다. 임시 연결에는 동시 요청 제한·SSE 미지원 등이 있다. 현재 상태 조회는 일반 HTTP 폴링을 사용하며 이번 접속 시험이 모든 장시간 AI 요청의 성공을 보장하지는 않는다.

## 종료

공개용 터미널 3개에서 각각 Ctrl+C로 종료한다. 개인용 서버나 다른 프로젝트를 일괄 종료하지 않는다. 기존 개인용 Tailscale 공유 설정은 그대로 유지한다.

## 2026-10-18의 이전 공유 DB 구성 검증 기록

처음에는 Tailscale Funnel의 8443번 공개 주소를 구성했으나, CLI가 공개 상태를 표시해도 일반 공개 DNS는 10분 이상 NXDOMAIN을 반환했다. 내부 접속 성공을 인터넷 성공으로 취급하지 않고 설치된 cloudflared의 임시 연결로 전환했다. 진단 중 잠시 변경한 443번은 개인용 Serve로 복원했고 8443번 Funnel은 껐다. 현재 Tailscale은 `tailnet only`다.

초대 모드에서 Cloudflare 주소의 공개 DNS와 전역 IP로 HTTPS 접속을 확인했다. 당시 초대 화면 200, 암호 없는 메인 307, 회사 API 401이었다. 로컬과 공유 HTTPS의 접근·다운로드 23건씩도 통과했다. 소유자 조회 200, 계정 토큰 없는 회사 자료 401, 일반 계정 유지보수 403, 다른 소유자 제안서·원문 404, 미확정 최종본 다운로드 409였다. 초대 해제 후에는 별도 기록 `open-*-verification.json`으로 쿠키 없는 메인 200, 이전 초대 화면의 메인 이동, 계정별 접근 제한을 다시 확인한다. 과거 초대 화면 캡처는 현재 화면을 뜻하지 않는다.

웹 ESLint·TypeScript·production build, 초대 암호·서명·만료·키 변경 검사, 연속 오입력 제한, 공개 빌드에 플래그·암호가 빠졌을 때의 503을 확인했다. 브라우저 초대 접속·시험 계정 로그인·공고 목록·로그아웃과 합성 PPTX 업로드·동일 바이트 다운로드를 확인했다. 시험 프로젝트는 보관하고 시험 계정은 비활성화·토큰 폐기한다. 회사 원문·기존 21쪽 출력 SHA는 보존한다. 시점별 주소·실행 증거는 비공개 `.local/public-demo/`에 기록한다. 선생님 PC의 실제 브라우저 시험은 별도다.
