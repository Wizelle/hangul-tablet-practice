# 태블릿 한글 자판 연습

아이패드와 전자칠판에서 사용하는 한글 자판 연습 웹앱입니다.

- 1단계 자판 연습과 2단계 주제별 낱말 연습
- 교사용 화면에서 쉬움·어려움 낱말 수정 및 학생용 링크 생성
- 자판은 짧은 ‘탁’, 메뉴는 ‘뾱’ 효과음 사용
- 아이패드 기기 음성을 우선 사용하고 필요할 때 내장 음성 파일 사용

정적 웹앱입니다. `index.html`, `hangul-shapes.js`, `clips.js`, `reading.wav`, `check.wav`, `keycap.png`를 같은 폴더에서 웹 서버로 제공하세요.

`hangul-shapes.js`에는 초성·중성·종성별 한글 윤곽이 들어 있습니다. 글꼴 윤곽의 라이선스는 `OFL-NotoSansKR.txt`를 참고하세요.

윤곽을 다시 생성하려면 Noto Sans KR 가변 글꼴과 `harfbuzzjs`를 준비한 뒤 `tools/build-hangul-shapes.mjs`의 사용법을 따르세요.
