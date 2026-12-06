# 연아샘 랭킹

연세대학교 치과대학 친구들용 랭킹 게임 사이트 (10명 안팎). 게임 17개는 굿모닝 마니또 랭킹 게임에서 가져와 이름·캐릭터(이빨)를 바꿈.

- **입장**: 닉네임(최대 5글자) + PIN 4자리 (처음이면 등록, 다른 기기에서도 같은 닉네임·PIN으로 이어서)
- **코인**: 게임 한 판 +1 (3초에 한 번까지) · 게임 1등 신기록(방 최고 기록 경신) +100 · 1코인 걸고 1% 확률로 99코인
- **전체 랭킹**: 코인 많은 순 · 대시보드에 게임별 순위 전부 · 실시간 소식
- **정오 투표**: 매일 12시(한국 시간) 마감. 최다득표자 -100코인(동점이면 모두). 정오가 지난 뒤 처음 접속한 사람의 브라우저가 결과를 한 번 기록함 (`penalties/<날짜>`), 벌점은 코인에서 바로 빠져 보임
- **커뮤니티**: 글·댓글(500자) · 좋아요 · 내 글/댓글 삭제

## 구조

- 페이지: GitHub Pages (`public/` 폴더, `main`에 올리면 자동 배포)
- 저장: Firebase Realtime Database + Authentication(이메일/비밀번호)
  - 닉네임+PIN은 내부적으로 `u<해시>@players.example.com` / `gm-rank-<PIN>` 계정이 됨
- 테스트: `node dev.mjs` 후 `http://localhost:5173/?mock` — Firebase 대신 그 브라우저 안의 가짜 저장소를 씀 (`?mock` 없이 열면 실제 DB에 연결되니 주의)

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

- `public/games.js` — 원본 사이트의 게임 코드 (이름·이빨 캐릭터·색만 수정)
- `public/icons.js` — 게임 아이콘
- `public/app.js` — 화면 (홈·게임·투표·커뮤니티·뽑기)
- `public/backend.js` — 코인·기록·투표·커뮤니티 규칙
- `public/store-firebase.js` — Firebase 저장 · `public/store-mock.js` — `?mock` 테스트용 저장
- `database.rules.json` — Realtime Database 보안 규칙
- `dev.mjs` — 로컬 확인용 정적 서버
