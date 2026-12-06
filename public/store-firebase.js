// 저장소 어댑터: Firebase (Realtime Database + Authentication)
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getDatabase, ref, onValue, query, limitToLast, get, set, push, update, remove, runTransaction } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

export function createStore(config) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = getDatabase(app);
  let offset = 0;
  onValue(ref(db, '.info/serverTimeOffset'), (s) => { offset = Number(s.val()) || 0; });
  return {
    kind: 'firebase',
    now: () => Date.now() + offset,
    uid: () => (auth.currentUser ? auth.currentUser.uid : ''),
    onAuth: (cb) => onAuthStateChanged(auth, (u) => cb(u ? u.uid : '')),
    signIn: async (email, pass) => (await signInWithEmailAndPassword(auth, email, pass)).user.uid,
    signUp: async (email, pass) => (await createUserWithEmailAndPassword(auth, email, pass)).user.uid,
    signOut: () => signOut(auth),
    get: async (path) => (await get(ref(db, path))).val(),
    set: (path, v) => set(ref(db, path), v),
    push: async (path, v) => (await push(ref(db, path), v)).key,
    update: (ups) => update(ref(db), ups),
    remove: (path) => remove(ref(db, path)),
    // fn(현재값) → 새 값, undefined면 취소
    tx: async (path, fn) => { const r = await runTransaction(ref(db, path), fn); return { committed: r.committed, val: r.snapshot.val() }; },
    on: (path, cb, { last } = {}) => onValue(last ? query(ref(db, path), limitToLast(last)) : ref(db, path), (s) => cb(s.val()), () => cb(undefined)),
    onConnected: (cb) => onValue(ref(db, '.info/connected'), (s) => cb(!!s.val())),
  };
}
