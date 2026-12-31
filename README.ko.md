# [Recneo](https://recneo.com/ko/)

### 사진 흰 테두리, EXIF·필름 프레임, 합치기·분할, 모자이크·가리기, 무손실 EXIF·C2PA 삭제까지 브라우저에서 끝내는 무료 스튜디오.

MIT License · README: [English](./README.md) · [日本語](./README.ja.md) · 한국어

![Recneo 포토 프레임 스튜디오](./assets/preview.jpg)

## Recneo란?

Recneo는 앱 설치나 서버 업로드 없이, 브라우저만으로 사진 프레임을 만들고 SNS 레이아웃 편집, 스크린샷 개인정보 가리기, EXIF·AI 메타데이터 정리를 처리할 수 있는 가벼운 오픈소스 웹 도구입니다.

SNS에 사진을 올리기 전에 깔끔한 흰 테두리나 카메라 설정이 적힌 프레임을 씌우고 싶을 뿐인데, 기존 모바일 앱들은 화질이 떨어지거나 워터마크가 붙고 기본 템플릿마저 구독 결제를 요구하는 점이 불편해서 직접 만들었습니다.

## 포토 프레임, 흰 테두리, 35mm 필름 프레임

메인 [무료 포토 프레임 스튜디오](https://recneo.com/ko/photo-frame)에서는 7가지 레이아웃(Minimal White, Classic EXIF, Cinematic 2.39:1, 35mm Film, Editorial Mat, Frosted Glass, Gallery Print) 중 원하는 스타일을 골라 여백과 비율을 조절하고 원본 해상도 그대로 저장할 수 있습니다.

원하는 작업으로 바로 들어가고 싶다면 전용 페이지를 이용하면 됩니다. 인스타그램용으로 사진 잘림 없이 여백을 채워주는 [사진 흰 테두리 · 인스타 여백](https://recneo.com/ko/white-border)(`4:5`, `1:1`, `3:4`, `9:16`, 원본 비율 지원), 후지필름·라이카·소니·리코 GR·핫셀블라드·캐논·니콘·스마트폰 사진의 촬영 정보를 자동으로 표시하는 [카메라 EXIF 프레임](https://recneo.com/ko/exif-frame), Kodak Portra 400·Ilford HP5·CineStill 800T 같은 아날로그 네거티브 테두리를 넣는 [35mm 필름 프레임](https://recneo.com/ko/film-frame)이 준비되어 있습니다.

사진에 EXIF가 들어 있으면 카메라 모델, 렌즈, 초점거리, 조리개, 셔터스피드, ISO를 로컬에서 읽어 여백에 깔끔하게 배치해 주며, 필름 스캔본처럼 메타데이터가 없는 사진은 텍스트를 직접 입력할 수 있습니다.

## 사진 합치기 및 이미지 분할

여러 장 비교 사진이나 인스타그램 파노라마 캐러셀도 자르기 걱정 없이 브라우저에서 바로 만들 수 있습니다.

- [사진 합치기 · 이미지 이어붙이기](https://recneo.com/ko/combine-photos): 최대 20장의 이미지를 가로 나란히, 세로 이어붙이기, 2~4열 그리드 콜라주로 병합합니다. 간격 조절, 흰 여백·투명 배경(PNG/WebP), 개별 회전·반전·드래그 순서 변경, 실행 취소/다시 실행, 저장 시 EXIF 삭제를 지원합니다.
- [이미지 분할 · 사진 3분할/9분할](https://recneo.com/ko/split-image): 한 장의 사진을 `3×3`(9분할), `2×2`(4분할), `1×3` 배너, 2분할 또는 끊김 없는 2~6장 인스타그램 파노라마 캐러셀(`4:5`, `3:4`, `1:1`, `9:16`)로 고화질 분할합니다. 드래그 구도 조정, 인스타 역순 번호, 개별·ZIP 일괄 저장, EXIF 삭제를 지원합니다.

## EXIF·GPS·AI/C2PA 메타데이터 및 스크린샷 개인정보 가리기

메타데이터는 촬영 설정을 기록할 때 유용하지만, 집 주소 같은 GPS 좌표나 기기 ID, AI 생성 프롬프트가 담긴 채로 공개되면 개인정보 노출로 이어질 수 있습니다.

- [무료 EXIF 확인·편집 뷰어](https://recneo.com/ko/exif-editor): 전체 메타데이터 태그를 조회·검색하고 촬영 날짜, 카메라 정보, 작성자, 저작권 필드를 로컬에서 수정할 수 있습니다.
- [무료 EXIF 제거기](https://recneo.com/ko/remove-exif): JPEG, PNG, WebP 파일의 EXIF, GPS, XMP, IPTC, 텍스트 주석을 일괄 삭제하고 ZIP으로 묶어 저장할 수 있습니다.
- [사진 위치정보 · GPS 삭제](https://recneo.com/ko/remove-gps): 카메라와 렌즈 설정은 유지한 채 GPS 위도·경도·고도 좌표만 제거합니다.
- [AI 메타데이터 · NAI · C2PA 확인 및 삭제](https://recneo.com/ko/ai-metadata-remover): C2PA 서명(JPEG APP11, PNG `caBX`, WebP C2PA), IPTC `DigitalSourceType` AI 태그, Stable Diffusion / ComfyUI / Midjourney PNG 프롬프트, NovelAI 알파 채널 스텔스 메타데이터를 확인하고 일괄 삭제합니다(카메라 EXIF 유지 옵션 및 ZIP 저장 지원).
- [사진·이미지 모자이크 및 개인정보 가리기](https://recneo.com/ko/redact-image): 스크린샷의 텍스트 영역을 자동 감지해 원클릭으로 가리며, AI 복원을 막는 비가역 단색/배경 지우기/노이즈 채우기(너비 흔들림 보정 포함), 얼굴·번호판 모자이크, 저장 시 EXIF·GPS·기기 ID 자동 제거를 제공합니다.

캔버스로 이미지를 다시 그려 저장하는 방식과 달리, EXIF 확인·편집, EXIF·GPS 제거, 일반 C2PA·메타데이터 제거 도구는 JPEG·PNG·WebP의 바이너리 세그먼트를 직접 수정하므로 원본 픽셀과 ICC 컬러 프로파일(`sRGB` / `Display P3`)이 손상되지 않습니다.

## 사진이 서버로 업로드되나요?

아니요. 모든 이미지 처리는 순수 HTML·CSS와 바닐라 JavaScript 엔진 5개(`frame-studio.js`, `exif-engine.js`, `combine-engine.js`, `split-engine.js`, `redact-engine.js`)만으로 브라우저 안에서 끝납니다. 백엔드 서버도, 이미지 저장소도, 로그인도 없습니다. 이 저장소의 코드를 직접 읽어보거나 편집 중에 브라우저 개발자 도구의 Network 탭을 열어보면 이미지 데이터가 외부로 전송되지 않는다는 것을 확인할 수 있습니다.

## 참고할 점과 한계

사진 프레임, 합치기, 분할, 모자이크·가리기 기능은 HTML5 Canvas에서 새 이미지를 렌더링하므로 JPEG로 내보낼 때 선택한 품질로 다시 인코딩됩니다(무손실 저장이 필요하면 PNG를 선택해 주세요). 원본 파일 바이트를 재압축 없이 무손실로 다루는 것은 별도의 메타데이터 제거·EXIF 편집 도구에만 해당됩니다(PNG 알파 채널 픽셀을 수정하는 NovelAI 스텔스 메타데이터 제거 제외).

모든 작업이 브라우저 메모리에서 처리되기 때문에, 모바일 환경에서 고화소 사진을 한꺼번에 아주 많이 처리하면 기기 RAM 용량의 제한을 받을 수 있습니다.

지원하는 입력 형식은 JPEG, PNG, WebP입니다. 카메라 RAW 파일(`.ARW`, `.CR3`, `.RAF`, `.DNG`)은 먼저 JPEG나 PNG로 변환한 뒤 불러와야 합니다.

## 로컬에서 실행하기

별도의 설치나 빌드 과정은 필요 없습니다. 아무 정적 파일 서버로 저장소 루트를 띄우면 바로 동작합니다.

    npx serve .

`npx serve .`를 쓰면 `/ko/white-border`, `/ko/redact-image`, `/ko/remove-exif` 같은 확장자 없는 경로가 자동으로 연결됩니다. `python3 -m http.server 8000`을 사용할 경우에는 `.html` 경로로 직접 열면 됩니다.

## 피드백

특정 카메라 기종의 EXIF 태그가 어색하게 읽히거나 추가되었으면 하는 필름 테두리·레이아웃·메타데이터 형식이 있다면 편하게 [Issue](https://github.com/nextdiy/recneo-photo-frame/issues)를 남겨주세요.
