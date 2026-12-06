// Firebase 콘솔 → 프로젝트 설정 → 내 앱 → firebaseConfig (웹에 공개되는 값이라 올려도 됨)
// null 로 바꾸면 로컬 확인용 서버(dev.mjs)를 씀. 주소에 ?local 을 붙여도 로컬 서버를 씀.
const FIREBASE = {
  apiKey: 'AIzaSyBR915JH7I-dOpHz40v5phgfMTBnQ0HAxU',
  authDomain: 'ranking-game-ba3b5.firebaseapp.com',
  databaseURL: 'https://ranking-game-ba3b5-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'ranking-game-ba3b5',
  storageBucket: 'ranking-game-ba3b5.firebasestorage.app',
  messagingSenderId: '327071317671',
  appId: '1:327071317671:web:03adaf0c492f7faa34e582',
};
export const FIREBASE_CONFIG = new URLSearchParams(location.search).has('local') ? null : FIREBASE;
