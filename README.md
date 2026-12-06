# 굿모닝 랭킹

굿모닝 마니또의 랭킹 게임 17개만 모은 사이트. 10명 안팎 한 그룹용.

- **입장**: 닉네임 + PIN 4자리 (처음이면 등록, 다른 기기에서도 같은 닉네임·PIN으로 이어서)
- **코인**: 게임 한 판 +1 (3초에 한 번까지) · 게임 1등 신기록(방 최고 기록 경신) +100 · 1코인 걸고 1% 확률로 99코인
- **전체 랭킹**: 코인 많은 순 · 대시보드에 게임별 순위 전부 · 실시간 소식

## 구조

- 페이지: GitHub Pages (`public/` 폴더, `main`에 올리면 자동 배포)
- 저장: Firebase Realtime Database + Authentication(이메일/비밀번호)
  - 닉네임+PIN은 내부적으로 `u<해시>@players.example.com` / `gm-rank-<PIN>` 계정이 됨
- `public/config.js`의 `FIREBASE_CONFIG`가 `null`이면 로컬 확인용 서버(`node dev.mjs`, 메모리 저장)를 씀

## Firebase 설정

1. 콘솔에서 프로젝트 만들기 (애널리틱스 끔)
2. Realtime Database 만들기 (싱가포르, 잠금 모드)
3. Authentication → 이메일/비밀번호 사용 설정
4. 프로젝트 설정 → 웹 앱 등록 → `firebaseConfig`를 `public/config.js`에
5. Realtime Database → 규칙 탭에 `database.rules.json` 내용을 붙여 넣고 게시

## 관리자

1. 사이트에 입장한 뒤 주소 끝에 `#admin`을 붙이면 내 uid가 보임
2. Firebase 콘솔 → Realtime Database → 데이터에서 `admins` 아래에 `<내 uid>: true` 추가
3. 그러면 `#admin` 칸에서 코인 주기/빼기 · 참가자 지우기 · 시즌 초기화 · 전부 지우기 가능

데이터를 직접 고치고 싶으면 Firebase 콘솔 데이터 탭에서 바로 고쳐도 됨.

## 한계

코인 계산과 뽑기는 각자의 브라우저에서 돌아간다. 남의 기록·코인은 규칙으로 막혀 있지만,
개발자 도구를 쓰면 자기 코인은 부풀릴 수 있다 (친구끼리 재미용).

## 파일

- `public/games.js` — 원본 사이트의 게임 코드 (점수 안내 문구만 수정)
- `public/icons.js` — 원본 게임 아이콘
- `public/app.js` — 입장·대시보드·랭킹 게임·코인 뽑기 화면
- `public/backend-firebase.js` — Firebase 저장 · `public/backend-http.js` — 로컬 확인용
- `database.rules.json` — Realtime Database 보안 규칙
- `api/`, `dev.mjs` — 로컬 확인용 서버
