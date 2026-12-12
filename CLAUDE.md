# gm27-party 작업 규칙

친구 모임(GM27기) 연말 파티 게임 사이트. 사용자는 이 프로젝트를 계속 커스터마이징한다.

## 원칙
- 새 프로젝트를 만들거나 ZIP으로 전달하지 않는다. 이 저장소를 직접 수정 → 테스트 → `main`에 push → Vercel 자동 배포.
- 프레임워크 도입 금지. 순수 HTML/CSS/JS 유지. `index.html` 더블클릭(file://) 오프라인 실행이 계속 되어야 한다.
- 기존 게임 데이터·기능 삭제 금지. 사용자가 요청한 범위만 바꾼다 (예: 첫 화면 작업 시 메뉴·게임 디자인은 건드리지 않음).
- 실제로 하지 않은 배포·테스트를 완료했다고 보고하지 않는다.
- 사진은 친구들의 개인 사진. 접근 제한(middleware.js)을 약화하거나 우회하는 변경 금지. 공개 Blob/공개 URL에 사진을 두지 않는다.

## 구조
- 게임 로직: `app.js`, `style.css`, `data/*.js`
- 첫 화면 디자인: `js/design-store.js`, `js/opening.js`, `js/design-editor.js`, `css/opening.css`
- 서버(Vercel): `middleware.js` (SITE_PASSWORD 쿠키 로그인), `api/design.js` (ADMIN_PASSWORD, 비공개 Blob)
- Vercel: team `team_g0doHgC7FjsdYPXsYA5VG8AD`, project `prj_hzPL0dkxeuHmH5US4qhnWtsFGds2` (gm27-party), Blob store `store_VTKc672qD17Ifcro` (private)

## 테스트 체크리스트
1. `node --check` 모든 JS
2. Playwright(Chrome)로 file:// 1920×1080 실행: 콘솔 에러 0, 첫 화면·메뉴·6개 게임 진입, 점수 중복 반영 없음
3. 배포 후: 비밀번호 없이 `/`, `/assets/group-photo.jpg`, `/api/design` 가 401인지 확인, 로그인 후 200
