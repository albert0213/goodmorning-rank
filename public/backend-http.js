// 로컬 확인용 백엔드: dev.mjs의 /api/room 을 3초마다 물어봄
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* 무시 */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* 무시 */ } },
};
const fail = (code) => { const e = new Error(code); e.code = code; return e; };
const nameKey = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 12).toLowerCase().replace(/\s/g, '');

export function createBackend() {
  let me = null;
  try { me = JSON.parse(store.get('rg:me') || 'null'); } catch { /* 무시 */ }
  if (me && !me.key) me.key = nameKey(me.name);
  let onState = () => {};
  let onStatus = () => {};
  let timer = 0;
  let slow = false;

  async function api(body) {
    let r;
    try {
      r = body ? await fetch('/api/room', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        : await fetch('/api/room', { cache: 'no-store' });
    } catch { throw fail('net'); }
    const j = await r.json().catch(() => ({ ok: false, code: 'server' }));
    if (!r.ok || j.ok === false) throw fail(j.code || 'server');
    return j;
  }
  function emit(state) {
    onStatus(true);
    // 서버에서 지워졌으면 로그아웃
    if (me && !state.players.some((p) => p.key === me.key)) { me = null; store.del('rg:me'); }
    onState(state);
  }
  async function poll() {
    clearTimeout(timer);
    if (document.visibilityState === 'visible') {
      try { emit(await api()); } catch { onStatus(false); }
    }
    timer = setTimeout(poll, slow ? 8000 : 3000);
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') poll(); });
  addEventListener('online', poll);
  const auth = () => { if (!me) throw fail('no_player'); return { name: me.name, pin: me.pin }; };

  return {
    kind: 'http',
    me: () => me,
    ready: Promise.resolve(),
    start(stateCb, statusCb) { onState = stateCb; onStatus = statusCb; poll(); },
    setSlow(v) { slow = v; if (!v) poll(); },
    async join(name, pin) {
      const r = await api({ action: 'join', name, pin });
      me = { name: r.me.name, key: r.me.key, pin };
      store.set('rg:me', JSON.stringify(me));
      emit(r.state);
      return { me, joined: !!r.joined };
    },
    async logout() { me = null; store.del('rg:me'); },
    async score(game, value) { const r = await api({ action: 'score', ...auth(), game, value }); emit(r.state); return r; },
    async bet() { const r = await api({ action: 'bet', ...auth() }); emit(r.state); return r; },
    async admin(op, extra) { const r = await api({ action: 'admin', op, ...extra }); emit(r.state); return r; },
    adminHelp: '서버 환경 변수 ADMIN_KEY 값을 넣어요',
  };
}
