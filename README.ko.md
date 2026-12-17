# [Recneo](https://recneo.com/ko/)

### 브라우저에서 사진 흰 테두리, 카메라 EXIF 프레임, 35mm 필름 프레임을 추가하는 무료 스튜디오.

MIT License · README: [English](./README.md) · [日本語](./README.ja.md) · 한국어

![Recneo 포토 프레임 스튜디오](./assets/preview.jpg)

## Recneo란?

Recneo는 앱 설치나 서버 업로드 없이, 브라우저만으로 사진 프레임을 만들고 EXIF 메타데이터를 정리할 수 있는 가벼운 오픈소스 웹 도구입니다.

SNS에 사진을 올리기 전에 깔끔한 흰 테두리나 카메라 설정이 적힌 프레임을 씌우고 싶을 뿐인데, 기존 모바일 앱들은 화질이 떨어지거나 워터마크가 붙고 기본 템플릿마저 구독 결제를 요구하는 점이 불편해서 직접 만들었습니다.

## 포토 프레임, 흰 테두리, 35mm 필름 프레임

메인 [무료 포토 프레임 스튜디오](https://recneo.com/ko/photo-frame)에서는 7가지 레이아웃(Minimal White, Classic EXIF, Cinematic 2.39:1, 35mm Film, Editorial Mat, Frosted Glass, Gallery Print) 중 원하는 스타일을 골라 여백과 비율을 조절하고 원본 해상도 그대로 저장할 수 있습니다.

원하는 작업으로 바로 들어가고 싶다면 전용 페이지를 이용하면 됩니다. 인스타그램용으로 사진 잘림 없이 여백을 채워주는 [사진 흰 테두리 · 인스타 여백](https://recneo.com/ko/white-border)(`4:5`, `1:1`, `3:4`, `9:16`, 원본 비율 지원), 후지필름·라이카·소니·리코 GR·캐논·니콘·스마트폰 사진의 촬영 정보를 자동으로 표시하는 [카메라 EXIF 프레임](https://recneo.com/ko/exif-frame), Kodak Portra 400·Ilford HP5·CineStill 800T 같은 아날로그 네거티브 테두리를 넣는 [35mm 필름 프레임](https://recneo.com/ko/film-frame)이 준비되어 있습니다.

사진에 EXIF가 들어 있으면 카메라 모델, 렌즈, 초점거리, 조리개, 셔터스피드, ISO를 로컬에서 읽어 여백에 깔끔하게 배치해 주며, 필름 스캔본처럼 메타데이터가 없는 사진은 텍스트를 직접 입력할 수 있습니다.

## EXIF 확인·편집과 메타데이터 제거

EXIF 정보는 촬영 설정을 기록하거나 프레임에 표시할 때는 유용하지만, 집 주소 같은 GPS 위치정보가 담긴 채로 온라인에 올라가면 개인정보 노출로 이어질 수 있습니다.

이미 브라우저에서 EXIF 바이너리를 직접 해석하고 있기 때문에, 전체 메타데이터 태그를 조회·검색하고 촬영 날짜·카메라 정보·저작권을 수정할 수 있는 [무료 EXIF 확인·편집 뷰어](https://recneo.com/ko/exif-editor)도 함께 넣었습니다.

공유 전에 파일을 깨끗하게 정리하고 싶을 때는 [무료 EXIF 제거기](https://recneo.com/ko/remove-exif)(EXIF·GPS·XMP·IPTC 일괄 제거 및 ZIP 묶음 저장 지원)를, 카메라와 렌즈 설정은 그대로 두고 위치 좌표만 지우고 싶을 때는 [사진 위치정보 · GPS 삭제](https://recneo.com/ko/remove-gps)를 사용하면 됩니다.

캔버스로 이미지를 다시 그려 저장하는 방식과 달리, EXIF 확인·편집·제거 도구는 JPEG와 PNG의 바이너리 세그먼트를 직접 수정하므로 원본 픽셀과 ICC 컬러 프로파일(sRGB / Display P3)이 손상되지 않습니다.

## 사진이 서버로 업로드되나요?

아니요. 모든 처리는 순수 HTML·CSS와 바닐라 JavaScript 파일 두 개(`frame-studio.js`, `exif-engine.js`)만으로 브라우저 안에서 끝납니다. 백엔드 서버도, 로그인도, 분석 스크립트도 없습니다. 이 저장소의 코드를 직접 읽어보거나 사용 중에 브라우저 개발자 도구의 Network 탭을 열어두면 외부 전송이 전혀 없다는 것을 확인할 수 있습니다.

## 참고할 점과 한계

사진에 프레임을 씌우는 기능은 HTML5 Canvas에서 새 이미지를 렌더링하므로 JPEG로 내보낼 때 선택한 품질로 다시 인코딩됩니다(무손실 저장이 필요하면 PNG를 선택해 주세요). 원본 파일 바이트를 재압축 없이 무손실로 다루는 것은 별도의 EXIF 제거·편집 도구에만 해당됩니다.

모든 작업이 브라우저 메모리에서 처리되기 때문에, 모바일 환경에서 고화소 사진을 한꺼번에 아주 많이 처리하면 기기 RAM 용량의 제한을 받을 수 있습니다.

지원하는 입력 형식은 JPEG, PNG, WebP입니다. 카메라 RAW 파일(`.ARW`, `.CR3`, `.RAF`, `.DNG`)은 먼저 JPEG나 PNG로 변환한 뒤 불러와야 합니다.

## 로컬에서 실행하기

별도의 설치나 빌드 과정은 필요 없습니다. 아무 정적 파일 서버로 저장소 루트를 띄우면 바로 동작합니다.

    npx serve .

`npx serve .`를 쓰면 Cloudflare Pages와 마찬가지로 `/ko/white-border`, `/ko/remove-exif` 같은 확장자 없는 경로가 자동으로 연결됩니다. `python3 -m http.server 8000`을 사용할 경우에는 `.html` 경로로 직접 열면 됩니다.

## 피드백

특정 카메라 기종의 EXIF 태그가 어색하게 읽히거나 추가되었으면 하는 필름 테두리·비율이 있다면 편하게 [Issue](https://github.com/nextdiy/recneo-photo-frame/issues)를 남겨주세요.
