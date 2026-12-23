# EDU

## 현재 설치된 애플리케이션

EDU 서버에서 **한글 놀이**와 **Face-line** 두 웹 앱을 제공합니다. [메인 페이지](public/index.html)는 현재 한글 놀이를 바로 엽니다. 각 앱은 아래 경로로 직접 실행할 수도 있습니다.

| 애플리케이션 | 어떤 일을 할 수 있나요? | 서버 경로 | 프로젝트 문서 |
| --- | --- | --- | --- |
| **한글 놀이** | 그림과 낱말을 연결하고, 퍼즐과 끝말잇기를 풀고, 듣고 말하거나 쓰는 연습을 합니다. 직접 만든 도장으로 월별 칭찬 기록을 확인합니다. | `/game/hangul-play/` | [사용법·난이도·채점·기록 복원](game/hangul-play/README.md) |
| **Face-line** | 인물 사진에서 얼굴 부위를 찾아 보정하고 연필 스케치나 각인용 SVG를 만듭니다. 테두리와 문구를 조합한 도장도 PNG 또는 SVG로 저장합니다. | `/face-line/` | [사용법·처리 구조·설계와 저장 형식](face-line/README.md) |

### 어떤 앱에서 시작할까요?

- **아이와 낱말을 연습하려면** 한글 놀이에서 낱말 놀이나 듣기 놀이를 펼칩니다. 문제 수와 기본 난이도는 설정에서 변경합니다.
- **사진을 각인용으로 편집하려면** Face-line에서 사진을 선택하고 연필 스케치와 각인용 SVG 탭을 차례로 확인합니다.
- **도장 편집 중 사진이 필요하면** 한글 놀이의 사용자 버튼으로 Face-line을 엽니다. 임베디드 화면에서는 SVG가 미리보기로 바로 전달되며, 단독 실행에서는 SVG 파일을 다운로드합니다. 자세한 내용은 [두 앱을 함께 사용할 때](#두-앱을-함께-사용할-때)를 참고하세요.

## 처음 실행하기

Node.js와 npm이 설치된 환경에서 저장소를 내려받고 루트 디렉터리에서 실행합니다. 별도 빌드 과정은 없습니다.

```powershell
git clone https://github.com/blackzara/edu.git
cd edu
npm ci
$env:HOST = '127.0.0.1'
node server.js
```

[메인 화면](http://127.0.0.1:8080/)을 열면 한글 놀이로 이동합니다. [한글 놀이](http://127.0.0.1:8080/game/hangul-play/)와 [Face-line](http://127.0.0.1:8080/face-line/)에 직접 접속할 수도 있습니다. 서버는 터미널에서 Ctrl+C로 종료합니다.

### 같은 Wi-Fi에서 휴대폰으로 확인하기

[server.js](server.js)의 기본값은 개발 PC에 할당한 `192.168.0.9`와 포트 `8080`입니다. 해당 PC에서는 새 터미널에서 `node server.js`만 실행하면 됩니다. 다른 PC에서는 `ipconfig`로 Wi-Fi IPv4 주소를 확인하고 아래 주소를 바꿔 실행합니다.

```powershell
$env:HOST = '192.168.0.9'
$env:PORT = '8080'
node server.js
```

휴대폰에서 `http://192.168.0.9:8080/`을 엽니다. 연결이 안 되면 PC의 주소와 방화벽 설정을 확인합니다. 마이크 권한과 앱 설치는 브라우저에 따라 일반 HTTP 환경에서 제한되므로 휴대폰에서는 HTTPS 배포 주소로도 확인합니다.

## 소스와 제공 경로

| 저장소 경로 | Express 접속 경로 | 용도 |
| --- | --- | --- |
| [public/index.html](public/index.html) | `/` | 공통 시작 화면. 현재 한글 놀이로 자동 이동 |
| [game/hangul-play/public/](game/hangul-play/public/) | `/game/hangul-play/` | 한글 놀이 화면, CSS, JavaScript, 사전 데이터 |
| [game/hangul-play/app/](game/hangul-play/app/) | `/game/hangul-play/app/` | 설치 매니페스트와 아이콘 |
| [face-line/public/](face-line/public/) | `/face-line/` | 사진 편집 화면, AI 모델, WASM, HEIC 변환기 |
| [game/hangul-play/docs/](game/hangul-play/docs/) | 문서 전용 | 학습 단계와 그림 참고 자료 |

서버는 각 앱의 공개 디렉터리를 URL에 연결합니다. 브라우저 주소에 `public`을 넣지 않습니다. `node_modules`는 Git에서 제외하며 의존성은 [package-lock.json](package-lock.json)으로 복원합니다.

## 두 앱을 함께 사용할 때

1. 한글 놀이에서 **칭찬 → 칭찬 도장 만들기 → 사용자**를 선택합니다.
2. Face-line이 현재 화면 위에 열립니다. 사진을 선택하고 원하는 결과를 편집합니다.
3. **각인용 SVG**를 누르면 도장 편집창으로 돌아가 전달받은 도안이 미리보기에 표시됩니다. Face-line 도장에 문구가 있으면 첫 문구가 최대 16자까지 입력되고, 없으면 `참! 잘했어요^^!`이 입력됩니다. 도안은 원본 그대로 표시되며, 필요하면 한글 놀이 테두리·별·문구를 추가할 수 있습니다. 전달하지 않고 돌아가려면 Face-line 하단의 **← 돌아가기**를 누릅니다.

Face-line의 문구는 원본 SVG에 포함된 채 전달되고, 첫 문구만 입력란에도 별도로 전달됩니다. 추가 장식을 켜도 원본에 문구가 있으면 중복으로 덧그리지 않습니다. **확인**을 눌러 내 도장에 저장합니다. SVG 원문은 브라우저 저장소에 임시 저장하지 않고 iframe 메시지로 전달합니다.

한글 놀이 진도와 도장 설정은 해당 브라우저에 저장됩니다. Face-line을 단독 실행하면 **각인용 SVG** 버튼으로 파일을 바로 다운로드할 수 있습니다. 주소나 기기를 변경하기 전에는 한글 놀이 설정에서 기록을 JSON으로 내보내세요.

## 정적 배포 시 확인할 사항

현재 저장소의 디렉터리 구조와 Express가 제공하는 URL 구조가 다릅니다. GitHub Pages용 배포본을 만들 때는 아래처럼 **각 공개 폴더의 내용**을 배치합니다.

```text
배포 루트/
├── index.html
├── game/hangul-play/
│   ├── hangulplay.html
│   ├── app/
│   ├── css/
│   ├── js/
│   └── resources/
└── face-line/
    ├── faceline.html
    ├── ai/
    ├── css/
    ├── dist/
    └── js/
```

정적 서버에서는 Express의 리디렉션이 실행되지 않습니다. 배포본의 메인 페이지에서 자동 이동과 대체 링크가 모두 `./game/hangul-play/hangulplay.html`을 가리키게 하거나 해당 디렉터리에 별도 `index.html`을 제공합니다. Face-line의 진입 파일은 `face-line/faceline.html`입니다.

## 새 앱을 추가할 때

- 새 앱의 공개 파일을 전용 폴더에 두고 [server.js](server.js)에 서비스 경로를 연결합니다.
- [공통 시작 화면](public/index.html)의 자동 이동 태그를 제거하고 앱 선택 링크를 추가합니다.
- 앱마다 저장 키를 분리합니다. 배포 전 기존 진도 복원, 모바일 화면 전환, 저장 후 복귀를 확인합니다.
