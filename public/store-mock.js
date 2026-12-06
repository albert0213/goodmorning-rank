// 저장소 어댑터: 이 브라우저 안에서만 도는 가짜 저장소 (주소에 ?mock 을 붙이면 사용, 테스트용)
// 같은 브라우저의 탭끼리는 데이터가 실시간으로 공유되고, 로그인은 탭마다 따로 → 탭 여러 개로 대전 테스트 가능
const KEY = 'rg:mock';
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 무시 */ } };
const tabGet = (k) => { try { return sessionStorage.getItem(k) || ''; } catch { return ''; } };
const tabSet = (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* 무시 */ } };
const parts = (p) => String(p).split('/').filter(Boolean);
const clone = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
const err = (code) => { const e = new Error(code); e.code = code; return e; };

export function createStore() {
  let root = load(KEY, {});
  let accounts = load(KEY + ':auth', {});
  let uid = tabGet(KEY + ':uid');
  const subs = new Set();
  const authSubs = new Set();
  let n = 0;
  const read = (path) => { let v = root; for (const k of parts(path)) { if (v == null || typeof v !== 'object') return null; v = v[k]; } return v === undefined ? null : v; };
  const prune = (o) => { if (o && typeof o === 'object') { for (const k of Object.keys(o)) { o[k] = prune(o[k]); if (o[k] === null) delete o[k]; } return Object.keys(o).length ? o : null; } return o; };
  const write = (path, v) => {
    const ks = parts(path);
    if (!ks.length) { root = clone(v) || {}; return; }
    let o = root;
    for (const k of ks.slice(0, -1)) { if (!o[k] || typeof o[k] !== 'object') o[k] = {}; o = o[k]; }
    o[ks[ks.length - 1]] = clone(v);
    root = prune(root) || {};
  };
  const sync = () => { root = load(KEY, {}); }; // 다른 탭이 방금 쓴 것 위에 씀
  const notify = () => { save(KEY, root); queueMicrotask(() => { for (const s of subs) s(); }); };
  const pushKey = () => `${Date.now().toString(36)}${(n++).toString(36).padStart(4, '0')}${Math.random().toString(36).slice(2, 6)}`;
  const now = () => Date.now() + (Number(window.__mockShift) || 0);
  // 다른 탭에서 바꾸면 여기도 반영
  addEventListener('storage', (e) => { if (e.key === KEY) { root = load(KEY, {}); queueMicrotask(() => { for (const f of subs) f(); }); } });
  return {
    kind: 'mock',
    now,
    uid: () => uid,
    onAuth: (cb) => { authSubs.add(cb); queueMicrotask(() => cb(uid)); },
    async signIn(email, pass) { accounts = load(KEY + ':auth', {}); const a = accounts[email]; if (!a || a.pass !== pass) throw err('auth/invalid-credential'); uid = a.uid; tabSet(KEY + ':uid', uid); authSubs.forEach((f) => f(uid)); return uid; },
    async signUp(email, pass) { accounts = load(KEY + ':auth', {}); if (accounts[email]) throw err('auth/email-already-in-use'); const id = 'u' + pushKey(); accounts[email] = { pass, uid: id }; save(KEY + ':auth', accounts); uid = id; tabSet(KEY + ':uid', uid); authSubs.forEach((f) => f(uid)); return uid; },
    async signOut() { uid = ''; tabSet(KEY + ':uid', ''); authSubs.forEach((f) => f('')); },
    async get(path) { return clone(read(path)); },
    async set(path, v) { sync(); write(path, v); notify(); },
    async push(path, v) { sync(); const k = pushKey(); write(`${path}/${k}`, v); notify(); return k; },
    async update(ups) { sync(); for (const [p, v] of Object.entries(ups)) write(p, v); notify(); },
    async remove(path) { sync(); write(path, null); notify(); },
    async tx(path, fn) { sync(); const out = fn(clone(read(path))); if (out === undefined) return { committed: false, val: clone(read(path)) }; write(path, out); notify(); return { committed: true, val: clone(read(path)) }; },
    on(path, cb, { last } = {}) {
      const run = () => {
        let v = clone(read(path));
        if (last && v && typeof v === 'object') v = Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).slice(-last));
        cb(v);
      };
      subs.add(run);
      queueMicrotask(run);
      return () => subs.delete(run);
    },
    onConnected: (cb) => queueMicrotask(() => cb(true)),
    reset() { root = {}; for (const k of Object.keys(accounts)) delete accounts[k]; uid = ''; save(KEY, root); save(KEY + ':auth', accounts); tabSet(KEY + ':uid', ''); notify(); },
  };
}
