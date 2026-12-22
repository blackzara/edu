# Face-line

사진 한 장을 보정하고 연필 스케치, 각인용 SVG, 도장으로 편집합니다. [EDU 실행 안내](../README.md)에 따라 서버를 실행한 뒤 [Face-line](http://127.0.0.1:8080/face-line/)을 엽니다.

## 편집 흐름

| 탭 | 작업 |
| --- | --- |
| 사진 | AI 준비 후 사진을 선택하고 전체 또는 얼굴 부위별로 보정합니다. |
| 연필 스케치 | 선과 명암을 조절하고 지우개로 불필요한 부분을 지웁니다. |
| 각인용 SVG | 임계값과 잉크 색을 조절해 각인할 영역을 확인합니다. 기본색은 검정입니다. |
| 도장 | 이미지·테두리·문구를 조합합니다. 도장 잉크의 기본색은 빨강입니다. |

현재 저장 결과는 편집용 캔버스를 기준으로 만듭니다. SVG는 각 행에서 연속된 잉크 픽셀을 경로로 표현합니다. 사진 원본 해상도나 매끄러운 곡선 윤곽을 복원하지는 않습니다.

## 저장과 한글 놀이 복귀

- **흰 배경 PNG**와 **투명 PNG**는 파일로 내려받습니다.
- **각인용 SVG → 파일로 저장**은 도장 탭에서 `stamp_engraving.svg`, 각인 탭에서 `pencil_sketch_engraving.svg`를 생성합니다.
- **브라우저에 저장**은 `localStorage`의 `face-line.engraving.svg.v1`에 SVG 문자열 한 개를 보관합니다. 기존 값이 있으면 덮어쓰기 전에 확인합니다. 용량이 부족한 경우 파일 저장을 선택하세요.

한글 놀이에서 열면 [도장 편집기](../game/hangul-play/public/js/ui/stamp.js)가 전체 화면 iframe을 만듭니다. 브라우저 저장에 성공하면 같은 출처의 부모 창에 `face-line:svg-saved`를 보냅니다. 부모 창은 출처와 보낸 창을 확인한 뒤 iframe을 닫습니다. 메시지에는 SVG 원문이 포함되지 않으며 기존 도장과 칭찬 기록은 그대로 유지됩니다.

## 수정할 파일 찾기

| 경로 | 역할 |
| --- | --- |
| [faceline.html](public/faceline.html) 및 [css/](public/css/) | 탭과 편집 카드, 저장 선택창, 모바일 배치 |
| [js/main.js](public/js/main.js) | 사진 불러오기, 미리보기, 탭 전환 및 초기화 |
| [js/core/](public/js/core/) | 공유 상태와 화면 요소 참조 |
| [js/config/](public/js/config/) | 얼굴 부위, 슬라이더, 도장과 탭 설정 |
| [js/engines/](public/js/engines/) | 얼굴 인식, 마스크, 사진 보정, 스케치, 도장, 지우개 |
| [js/ui/](public/js/ui/) | 화면 확대·이동, 터치, 슬라이더, 레이어 편집 |
| [js/exporter.js](public/js/exporter.js) | PNG·SVG 출력, 로컬 저장, 저장 완료 알림 |

AI 준비에 실패하면 [ai/](public/ai/)의 모델, JavaScript 및 WASM 파일이 같은 앱 경로에서 제공되는지 확인합니다. HEIC 변환이 필요할 때는 [dist/](public/dist/)의 변환기를 불러옵니다.
