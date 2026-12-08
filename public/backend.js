// 연아샘 랭킹 — 데이터 규칙 (저장소 어댑터 위에서 돎: store-firebase.js 또는 store-mock.js)
// 코인: 한 판 +1 · 게임 1등 신기록 +100 · 1코인 걸기(1% 99코인) · 매일 정오 투표 최다득표 -100 · 대전(판돈 걸고 1등이 다 가져감) · 이름 바꾸기 -50
// 관리자(admins/<uid>)는 게임을 안 하므로 순위·참가자 목록·소식에서 숨김
// 정치: 투표는 하루 2번(정오·자정) · 20코인 내면 그 회차에 나를 찍은 사람 보기 · 코인 선물 · 긴급 탄핵(50코인, 1시간)
export const RULES = { play: 1, record: 100, bet: 1, jackpot: 99, odds: 100, penalty: 100, rename: 50, reveal: 20, impeach: 50, impeachMin: 3, impeachMinutes: 60 };
// 세금 국민투표 (한 번만): 18시 마감, 다수결. 1안 = 순위별 누진세 + 10등 이하 100코인 지원, 2안 = 일괄 50%
export const TAX = {
  closesAt: Date.parse('2026-12-08T18:00:00+09:00'),
  rates: [0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1, 0], // 1~9등
  grant: 100, // 10등 이하
  flat: 0.5,
  tie: 2, // 동점이면 2안
};
export function taxRows(players, plan) {
  // players: 실제 코인(벌점 뺀) 기준. 동점은 같은 등수(더 많은 사람 수 + 1)
  const rows = {};
  for (const p of players) {
    const c = Math.max(0, p.coins);
    const rank = 1 + players.filter((q) => q.coins > p.coins).length;
    let amount;
    if (plan === 1) amount = rank <= TAX.rates.length ? -Math.floor(c * TAX.rates[rank - 1]) : TAX.grant;
    else amount = -Math.floor(c * TAX.flat);
    rows[p.key] = { rank, coins: p.coins, amount };
  }
  return rows;
}
export const NAME_MAX = 5;
export const CHAT_MAX = 100;
export const SHOUT_MAX = 30; // 1등 한마디 (코인 1등, 게임별 1등)
// 대전: 판돈은 들어갈 때 미리 냄(나가면 돌려받음), 1등이 판돈 합계를 가져감(동점이면 나눔)
export const BATTLE = { stakes: [0, 5, 10, 30, 50, 100], max: 8, countdown: 4000, limit: 180000, grace: 8000, waitTTL: 30 * 60e3 };
const GAMES = {
  busrank: 36000, tower: 5000, zodiac: 12, stairs: 100000, magpie: 100000, alarm: 100000,
  shuttle: 100000, coffee: 100000, acorn: 100000, numbers: 1000, stroop: 100000, rope: 100000,
  lift: 100000, snake: 1000, bridge: 100000, orbit: 100000, morning: 5000,
};
const PLAY_GAP = 3000;
const MAX_PLAYERS = 30;
const FEED_LEN = 40;
const ROOMS_LEN = 30;
const KST = 9 * 3600e3;

const fail = (code) => { const e = new Error(code); e.code = code; return e; };
export const cleanName = (s) => String(s || '').replace(/[\u0000-\u001f<>.#$/[\]]/g, '').replace(/\s+/g, '').trim().slice(0, NAME_MAX);
const nameKey = (s) => cleanName(s).toLowerCase();
async function emailOf(key) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`gm-rank:${key}`));
  return `u${[...new Uint8Array(buf)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('')}@players.example.com`;
}
const pass = (pin) => `gm-rank-${pin}`;
const roll = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % RULES.odds === 0; };
const authErr = (ex) => {
  const c = String((ex && ex.code) || '');
  if (c.includes('network')) return fail('net');
  if (c.includes('too-many-requests')) return fail('too_many');
  if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found')) return fail('wrong_pin');
  if (c.includes('operation-not-allowed') || c.includes('configuration-not-found')) return fail('auth_off');
  return fail('server');
};

// 투표 회차: 하루 2번(한국 시간 정오·자정)에 닫힘
//   'YYYY-MM-DD'  = 그날 0시~12시, 정오에 마감 (예전 이름 그대로)
//   'YYYY-MM-DDn' = 그날 12시~24시, 자정에 마감. 글자 순서도 시간 순서와 같음 (D < Dn < D+1)
export function roundOf(t) {
  const d = new Date(t + KST);
  const day = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())).toISOString().slice(0, 10);
  return d.getUTCHours() < 12 ? day : `${day}n`;
}
export const closeAt = (round) => (round.endsWith('n')
  ? Date.parse(`${round.slice(0, 10)}T00:00:00+09:00`) + 86400e3
  : Date.parse(`${round}T12:00:00+09:00`));
const IMPEACH_MS = RULES.impeachMinutes * 60e3;

function tally(votes) {
  const t = {};
  for (const target of Object.values(votes || {})) if (typeof target === 'string') t[target] = (t[target] || 0) + 1;
  return t;
}

// 방 상태: wait(모이는 중) → count(곧 시작) → play → done(결과) / gone(30분 넘게 안 시작한 방)
function roomOf(id, r, now) {
  const players = Object.entries(r.players || {}).filter(([, p]) => p && p.name).map(([uid, p]) => ({
    uid, name: p.name, at: p.at || 0, score: Number(p.score) || 0, done: !!p.done, final: p.done ? Number(p.final) || 0 : null, started: !!p.started, claimed: !!p.claimed,
  })).sort((a, b) => a.at - b.at);
  const chat = Object.entries(r.chat || {}).filter(([, m]) => m && m.text).map(([mid, m]) => ({ id: mid, uid: m.uid, who: m.who, text: m.text, t: m.t || 0 })).sort((a, b) => a.t - b.t);
  const result = r.result || null;
  let phase = 'wait';
  if (result) phase = 'done';
  else if (r.state === 'play') phase = !(r.startAt > 0) || now < r.startAt ? 'count' : 'play';
  else if (now - (r.at || 0) > BATTLE.waitTTL) phase = 'gone';
  return { id, host: r.host, game: r.game, stake: Number(r.stake) || 0, at: r.at || 0, seed: r.seed || 0, startAt: r.startAt || 0, endAt: r.endAt || 0, phase, players, chat, result, pot: (Number(r.stake) || 0) * players.length };
}
function judge(room) {
  const scores = Object.fromEntries(room.players.map((p) => [p.uid, p.done ? p.final : p.score]));
  const top = Math.max(0, ...Object.values(scores));
  const win = room.players.filter((p) => scores[p.uid] === top);
  const pot = room.stake * room.players.length;
  const each = Math.floor(pot / win.length);
  const winners = Object.fromEntries(win.map((p, i) => [p.uid, each + (i === 0 ? pot - each * win.length : 0)]));
  return { scores, winners, pot, top };
}

export function createBackend(store) {
  let me = null;
  let onState = () => {};
  let onStatus = () => {};
  const raw = { players: null, best: null, feed: null, admins: null, rooms: null, votes: null, penalties: null, gifts: null, impeach: null, reveals: null, tax: null };
  const NEED = ['players', 'best', 'feed', 'rooms', 'votes', 'penalties', 'gifts', 'impeach', 'reveals', 'tax'];
  let state = null;

  function build() {
    const now = store.now();
    const pl = raw.players || {};
    const pens = raw.penalties || {};
    const penCount = {};
    const penLog = [];
    for (const [round, p] of Object.entries(pens)) {
      const ts = Object.keys((p && p.targets) || {});
      for (const uid of ts) penCount[uid] = (penCount[uid] || 0) + 1;
      penLog.push({ round, targets: ts.map((uid) => ({ uid, name: (pl[uid] && pl[uid].name) || '(나감)', votes: p.targets[uid] })), total: (p && p.total) || 0 });
    }
    penLog.sort((a, b) => (a.round < b.round ? 1 : -1));
    const adm0 = raw.admins || {};
    const impeach = Object.entries(raw.impeach || {}).filter(([, x]) => x && x.by && x.target).map(([id, x]) => {
      const vs = Object.entries(x.votes || {}).filter(([u]) => pl[u] && !adm0[u]);
      const res = x.result || null;
      if (res && res.passed) penCount[x.target] = (penCount[x.target] || 0) + 1;
      return {
        id, by: x.by, byName: (pl[x.by] && pl[x.by].name) || '(나감)', target: x.target, targetName: (pl[x.target] && pl[x.target].name) || '(나감)',
        at: x.at || 0, endAt: x.endAt || 0, yes: vs.filter(([, v]) => v === true).length, no: vs.filter(([, v]) => v === false).length,
        mine: me ? (x.votes || {})[me.key] : undefined, result: res, refunded: !!x.refunded, open: !res && now < (x.endAt || 0),
      };
    }).sort((a, b) => b.at - a.at);
    // 나를 찍은 사람: 20코인 내고 연 회차만 (reveals/<회차>/<나>)
    const votersFor = (round) => (me ? Object.entries((raw.votes || {})[round] || {}).filter(([, t]) => t === me.key).map(([v]) => (pl[v] && pl[v].name) || '(나감)') : []);
    const revealed = (round) => !!(me && ((raw.reveals || {})[round] || {})[me.key]);
    for (const x of penLog) { x.forMe = votersFor(x.round).length; x.revealed = revealed(x.round); x.who = x.revealed ? votersFor(x.round) : null; }
    const adm = raw.admins || {};
    const players = Object.entries(pl).filter(([uid, p]) => p && p.name && !adm[uid]).map(([uid, p]) => ({
      name: p.name, key: uid, at: p.at || 0, rawCoins: p.coins || 0,
      coins: (p.coins || 0) - (penCount[uid] || 0) * RULES.penalty,
      plays: p.plays || 0, bets: p.bets || 0, firsts: 0, penalties: penCount[uid] || 0, msg: typeof p.msg === 'string' ? p.msg : '',
    }));
    const byKey = Object.fromEntries(players.map((p) => [p.key, p]));
    const best = Object.fromEntries(Object.keys(GAMES).map((g) => [g, []]));
    for (const [g, rows] of Object.entries(raw.best || {})) {
      if (!best[g]) continue;
      for (const [uid, r] of Object.entries(rows || {})) if (byKey[uid] && r) best[g].push({ who: byKey[uid].name, key: uid, best: r.best, at: r.at || 0, msg: typeof r.msg === 'string' ? r.msg : '' });
      best[g].sort((a, z) => z.best - a.best || a.at - z.at);
      if (best[g][0]) byKey[best[g][0].key].firsts++;
    }
    players.sort((a, z) => z.coins - a.coins || z.firsts - a.firsts || a.at - z.at);
    const admNames = new Set(Object.keys(adm).map((uid) => pl[uid] && pl[uid].name).filter(Boolean));
    const feed = Object.values(raw.feed || {}).filter((x) => x && x.t && !admNames.has(x.who)).sort((a, z) => z.t - a.t);
    const rooms = Object.entries(raw.rooms || {}).filter(([, r]) => r && r.game && r.host).map(([id, r]) => roomOf(id, r, now)).sort((a, b) => b.at - a.at);
    const round = roundOf(now);
    const votes = (raw.votes || {})[round] || {};
    const vote = { round, closesAt: closeAt(round), tally: tally(votes), voters: Object.keys(votes).length, mine: me ? votes[me.key] || '' : '', revealed: revealed(round), who: revealed(round) ? votersFor(round) : null };
    const tx0 = raw.tax || {};
    const tv = Object.entries(tx0.votes || {}).filter(([u, v]) => byKey[u] && (v === 1 || v === 2));
    const tres = tx0.result || null;
    const tax = {
      closesAt: TAX.closesAt, open: !tres && now < TAX.closesAt,
      v1: tv.filter(([, v]) => v === 1).length, v2: tv.filter(([, v]) => v === 2).length,
      mine: me ? ((tx0.votes || {})[me.key] || 0) : 0,
      result: tres ? { plan: tres.plan, v1: tres.v1, v2: tres.v2, at: tres.at } : null,
      myRow: tres && me ? ((tres.rows || {})[me.key] || null) : null,
      paid: !!(me && (tx0.paid || {})[me.key]),
      rows: tres ? tres.rows || {} : null,
    };
    state = { storage: store.kind, now, rules: RULES, players, best, feed, rooms, vote, penalties: penLog, impeach, tax, admins: adm, amAdmin: !!(me && adm[me.key]) };
    return state;
  }
  let emitT = 0;
  const emit = () => {
    if (NEED.some((k) => raw[k] === null)) return;
    clearTimeout(emitT);
    emitT = setTimeout(() => { onState(build()); settle(); battleChores(); politicsChores(); taxChores(); }, 0);
  };

  // 지난 회차 정산: 정오가 지난 뒤 처음 들어온 사람이 한 번만 기록 (penalties/<회차> 가 없을 때만)
  let settling = false;
  async function settle() {
    if (settling || !me) return;
    const cur = roundOf(store.now());
    const due = Object.keys(raw.votes || {}).filter((r) => r < cur && !(raw.penalties || {})[r]);
    if (!due.length) return;
    settling = true;
    try {
      for (const r of due.sort()) {
        const t = tally(raw.votes[r]);
        const top = Math.max(0, ...Object.values(t));
        const targets = Object.fromEntries(Object.entries(t).filter(([, c]) => c === top && top > 0));
        const total = Object.values(t).reduce((a, b) => a + b, 0);
        const res = await store.tx(`penalties/${r}`, (cur0) => (cur0 ? undefined : { targets, total, at: store.now(), by: me.key }));
        if (res.committed && Object.keys(targets).length) {
          const names = Object.keys(targets).map((uid) => (raw.players[uid] && raw.players[uid].name) || '?');
          await store.push('feed', { t: store.now(), kind: 'penalty', who: names.join(', '), votes: top, coins: RULES.penalty, round: r });
        }
      }
    } catch { /* 다음 기회에 */ } finally { settling = false; }
  }

  // 대전 뒷정리: 결과 내기 · 내 몫 받기 · 오래된 대기방에서 돌려받기 (각자 자기 코인만 건드림)
  let chores = false;
  async function battleChores() {
    if (chores || !me || !state) return;
    chores = true;
    try {
      const now = store.now();
      for (const room of state.rooms) {
        const mine = room.players.find((p) => p.uid === me.key);
        if (!mine) continue;
        if (room.phase === 'play' && room.endAt > 0 && !room.result && (room.players.every((p) => p.done) || now > room.endAt + BATTLE.grace)) {
          const j = judge(room);
          const res = await store.tx(`rooms/${room.id}/result`, (cur) => (cur ? undefined : { scores: j.scores, winners: j.winners, pot: j.pot, at: now, by: me.key }));
          if (res.committed && room.players.length > 1) {
            const names = room.players.filter((p) => j.winners[p.uid]).map((p) => p.name);
            await store.push('feed', { t: now, kind: 'battle', who: names.join(', '), game: room.game, value: j.top, coins: j.pot, n: room.players.length });
          }
        }
        if (room.result && (room.result.winners || {})[me.key] && !mine.claimed) {
          const share = Number(room.result.winners[me.key]) || 0;
          const c = await store.tx(`rooms/${room.id}/players/${me.key}/claimed`, (cur) => (cur ? undefined : true));
          if (c.committed && share > 0) await store.tx(`players/${me.key}/coins`, (v) => (v || 0) + share);
        }
        if (room.phase === 'gone') await leaveRoom(room).catch(() => {});
      }
    } catch { /* 다음 기회에 */ } finally { chores = false; }
  }
  // 정치 뒷정리: 끝난 탄핵 결과 내기(아무나 한 번) · 가결되면 연 사람이 50코인 돌려받기 · 나에게 온 선물 받기
  let pchores = false;
  async function politicsChores() {
    if (pchores || !me || !state) return;
    pchores = true;
    try {
      const now = store.now();
      for (const x of state.impeach) {
        if (!x.result && now >= x.endAt) {
          const passed = x.yes > x.no && x.yes >= RULES.impeachMin;
          const r = await store.tx(`impeach/${x.id}/result`, (cur) => (cur ? undefined : { passed, yes: x.yes, no: x.no, at: now, by: me.key })).catch(() => ({}));
          if (r.committed) await store.push('feed', { t: now, kind: 'impeached', who: x.targetName, by: x.byName, passed, yes: x.yes, no: x.no, coins: passed ? RULES.penalty : RULES.impeach });
        }
        if (x.result && x.result.passed && x.by === me.key && !x.refunded) {
          const c = await store.tx(`impeach/${x.id}/refunded`, (cur) => (cur ? undefined : true));
          if (c.committed) await refund(RULES.impeach);
        }
      }
      for (const [id, g] of Object.entries(raw.gifts || {})) {
        if (!g || g.to !== me.key || g.claimed) continue;
        const c = await store.tx(`gifts/${id}/claimed`, (cur) => (cur ? undefined : true));
        if (c.committed) await store.tx(`players/${me.key}/coins`, (v) => (v || 0) + (Math.trunc(Number(g.amount)) || 0));
      }
    } catch { /* 다음 기회에 */ } finally { pchores = false; }
  }
  // 세금: 마감 뒤 처음 들어온 사람이 그 순간 순위로 결과를 한 번 기록 → 각자 자기 몫을 한 번만 반영
  let tchores = false, taxTry = 0;
  async function taxChores() {
    if (tchores || !me || !state || state.amAdmin) return;
    if (!state.tax.result && store.now() >= TAX.closesAt) { if (Date.now() - taxTry < 10e3) return; taxTry = Date.now(); }
    const t = state.tax;
    tchores = true;
    try {
      if (!t.result && store.now() >= TAX.closesAt) {
        const plan = t.v1 > t.v2 ? 1 : t.v2 > t.v1 ? 2 : TAX.tie;
        const rows = taxRows(state.players, plan);
        const at = store.now();
        const r = await store.tx('tax/result', (cur) => (cur ? undefined : { plan, v1: t.v1, v2: t.v2, at, by: me.key, rows })).catch(() => ({}));
        if (r.committed) {
          const total = Object.values(rows).filter((x) => x.amount < 0).reduce((a, x) => a - x.amount, 0);
          await store.push('feed', { t: at, kind: 'tax', who: '세무서', plan, v1: t.v1, v2: t.v2, coins: total });
        }
        return;
      }
      if (t.result && t.myRow && !t.paid) {
        const c = await store.tx(`tax/paid/${me.key}`, (cur) => (cur ? undefined : true));
        if (c.committed && t.myRow.amount) await store.tx(`players/${me.key}/coins`, (v) => Math.max(0, (v || 0) + t.myRow.amount));
      }
    } catch { /* 다음 기회에 */ } finally { tchores = false; }
  }
  async function pay(amount) {
    if (!amount) return;
    const uid = me.key;
    const pen = ((state && state.players.find((p) => p.key === uid)) || {}).penalties || 0;
    let broke = false;
    const tx = await store.tx(`players/${uid}`, (p) => {
      if (!p) return p;
      if ((p.coins || 0) - pen * RULES.penalty < amount) { broke = true; return undefined; }
      broke = false;
      p.coins = p.coins - amount;
      return p;
    });
    if (broke || !tx.committed) throw fail('no_coin');
  }
  const refund = (amount) => (amount ? store.tx(`players/${me.key}/coins`, (v) => (v || 0) + amount) : null);
  async function leaveRoom(room) {
    const uid = me.key;
    const others = room.players.filter((p) => p.uid !== uid);
    if (!others.length) await store.remove(`rooms/${room.id}`);
    else if (room.host === uid) await store.update({ [`rooms/${room.id}/players/${uid}`]: null, [`rooms/${room.id}/host`]: others[0].uid });
    else await store.remove(`rooms/${room.id}/players/${uid}`);
    await refund(room.stake);
  }
  const roomById = (id) => { const r = state && state.rooms.find((x) => x.id === id); if (!r) throw fail('no_room'); return r; };
  const myRoom = () => (state && me ? state.rooms.find((r) => ['wait', 'count', 'play'].includes(r.phase) && r.players.some((p) => p.uid === me.key)) : null);

  let readyDone;
  const ready = new Promise((ok) => { readyDone = ok; });
  let joining = false;
  store.onAuth(async (uid) => {
    if (!uid) { me = null; readyDone(); emit(); return; }
    try {
      const p = await store.get(`players/${uid}`);
      if (p) me = { name: p.name, key: uid };
      else if (!joining && !(me && me.key === uid)) me = null;
    } catch { /* 오프라인 */ }
    readyDone();
    emit();
  });
  const myUid = () => { const u = store.uid(); if (!u || !me) throw fail('no_player'); return u; };
  const isAdmin = (uid) => !!(raw.admins || {})[uid];

  return {
    kind: store.kind,
    me: () => me,
    ready,
    start(stateCb, statusCb) {
      onState = stateCb; onStatus = statusCb;
      const sub = (key, opts) => store.on(key, (v) => { if (v === undefined) { onStatus(false); return; } raw[key] = v || {}; emit(); }, opts);
      sub('players'); sub('best'); sub('feed', { last: FEED_LEN }); sub('rooms', { last: ROOMS_LEN });
      sub('votes'); sub('penalties'); sub('admins');
      sub('gifts', { last: 60 }); sub('impeach', { last: 20 }); sub('reveals'); sub('tax');
      store.onConnected((on) => onStatus(on));
      // 정오가 지나면 화면 회차 갱신 + 정산
      setInterval(() => { if (state && roundOf(store.now()) !== state.vote.round) emit(); }, 15000);
      // 대전 카운트다운·제한 시간은 시간이 지나면 바뀌므로 1초마다 확인
      setInterval(() => {
        if (!state) return;
        const now = store.now();
        if (state.impeach.some((x) => !x.result && now >= x.endAt)) { emit(); return; }
        if (!state.tax.result && now >= TAX.closesAt && Date.now() - taxTry >= 10e3) { emit(); return; }
        if (state.rooms.some((r) => (r.phase === 'count' && now >= r.startAt) || (r.phase === 'play' && now > r.endAt + BATTLE.grace) || (r.phase === 'wait' && now - r.at > BATTLE.waitTTL))) emit();
      }, 1000);
    },
    async join(name, pin) {
      const nm = cleanName(name);
      const key = nameKey(nm);
      if (!key) throw fail('no_name');
      if (!/^\d{4}$/.test(String(pin || ''))) throw fail('bad_pin');
      joining = true;
      try {
        const owner = await store.get(`names/${key}`);
        // 이름을 바꿔도 로그인 계정은 처음 이름(authKey)으로 만든 그대로 → 새 이름·옛 이름 모두 같은 계정으로 들어감
        let authKey = key;
        if (owner) { const op = await store.get(`players/${owner}`); if (op) authKey = op.authKey || op.nameKey || key; }
        const email = await emailOf(authKey);
        let uid;
        if (owner) {
          try { uid = await store.signIn(email, pass(pin)); } catch (ex) { throw authErr(ex); }
        } else {
          if (Object.keys(raw.players || {}).length >= MAX_PLAYERS) throw fail('full');
          try { uid = await store.signUp(email, pass(pin)); } catch (ex) {
            if (!String(ex.code || '').includes('email-already-in-use')) throw authErr(ex);
            try { uid = await store.signIn(email, pass(pin)); } catch (ex2) { throw authErr(ex2); }
          }
        }
        const existing = await store.get(`players/${uid}`);
        let joined = false;
        if (!existing) {
          const at = store.now();
          try { await store.set(`names/${key}`, uid); } catch { throw fail('taken'); }
          await store.set(`players/${uid}`, { name: nm, nameKey: key, authKey: key, at, coins: 0, plays: 0, bets: 0, lastPlay: 0 });
          await store.push('feed', { t: at, kind: 'join', who: nm });
          joined = true;
        }
        me = { name: existing ? existing.name : nm, key: uid };
        emit();
        return { me, joined };
      } catch (ex) {
        if (!me && store.uid()) await store.signOut().catch(() => {});
        throw ex.code ? ex : fail('server');
      } finally { joining = false; }
    },
    async logout() { me = null; await store.signOut(); emit(); },

    // 한 판 끝: 판 코인 +1(3초에 한 번), 내 최고면 기록, 방 1등 기록을 넘으면 +100
    async score(game, value) {
      if (!(game in GAMES)) throw fail('bad_game');
      const v = Math.floor(Number(value));
      if (!Number.isFinite(v) || v < 1 || v > GAMES[game]) throw fail('bad_value');
      const uid = myUid();
      const pl = raw.players || {};
      const rows = Object.entries((await store.get(`best/${game}`)) || {}).filter(([k]) => pl[k] && !isAdmin(k)).map(([k, r]) => ({ key: k, best: r.best, at: r.at || 0, who: pl[k].name }))
        .sort((a, z) => z.best - a.best || a.at - z.at);
      const mineRow = rows.find((x) => x.key === uid);
      const prev = mineRow ? mineRow.best : 0;
      const top = rows[0];
      const record = !top || v > top.best;
      const isNew = v > prev;
      const at = store.now();
      let playCoin = 0;
      const tx = await store.tx(`players/${uid}`, (p) => {
        if (!p) return p;
        playCoin = at - (p.lastPlay || 0) >= PLAY_GAP ? RULES.play : 0;
        p.coins = (p.coins || 0) + playCoin + (record ? RULES.record : 0);
        p.plays = (p.plays || 0) + 1;
        p.lastPlay = at;
        return p;
      });
      if (!tx.committed || !tx.val) throw fail('no_player');
      let rank = mineRow ? rows.indexOf(mineRow) + 1 : 0;
      const beat = record && top && top.key !== uid ? top.who : '';
      if (isNew) {
        const after = [...rows.filter((x) => x.key !== uid), { key: uid, best: v, at }].sort((a, z) => z.best - a.best || a.at - z.at);
        rank = after.findIndex((x) => x.key === uid) + 1;
        // 남한테서 1등을 뺏으면 예전 한마디는 지움(새로 남기기). 내 1등 기록을 또 깨면 한마디 그대로
        const up = { [`best/${game}/${uid}/best`]: v, [`best/${game}/${uid}/at`]: at };
        if (record && top && top.key !== uid) up[`best/${game}/${uid}/msg`] = null;
        await store.update(up);
        await store.push('feed', { t: at, kind: record ? 'record' : 'best', who: me.name, game, value: v, rank, beat, coins: record ? RULES.record : 0 });
      }
      return { prev, best: Math.max(v, prev), value: v, isNew, record, rank, earned: playCoin + (record ? RULES.record : 0), playCoin, beat };
    },

    // 1코인 걸기: 1% 확률로 99코인 (벌점 뺀 코인이 1 이상일 때만)
    async bet() {
      const uid = myUid();
      const pen = ((state && state.players.find((p) => p.key === uid)) || {}).penalties || 0;
      const win = roll();
      let broke = false;
      const tx = await store.tx(`players/${uid}`, (p) => {
        if (!p) return p;
        if ((p.coins || 0) - pen * RULES.penalty < RULES.bet) { broke = true; return undefined; }
        broke = false;
        p.coins = p.coins - RULES.bet + (win ? RULES.jackpot : 0);
        p.bets = (p.bets || 0) + 1;
        return p;
      });
      if (broke || !tx.committed) throw fail('no_coin');
      if (win) await store.push('feed', { t: store.now(), kind: 'jackpot', who: me.name, coins: RULES.jackpot });
      return { win };
    },

    // 이름 바꾸기: 50코인 (벌점 뺀 코인 기준). 옛 이름은 계속 내 것으로 남음(그 이름으로도 로그인 가능)
    async rename(name) {
      const uid = myUid();
      const nm = cleanName(name);
      const key = nameKey(nm);
      if (!key) throw fail('no_name');
      const cur = await store.get(`players/${uid}`);
      if (!cur) throw fail('no_player');
      if (nm === cur.name) throw fail('same_name');
      if (myRoom()) throw fail('in_room');
      const owner = key === cur.nameKey ? uid : await store.get(`names/${key}`);
      if (owner && owner !== uid) throw fail('name_taken');
      await pay(RULES.rename);
      if (!owner) {
        try { await store.set(`names/${key}`, uid); } catch { await refund(RULES.rename); throw fail('name_taken'); }
      }
      await store.update({ [`players/${uid}/name`]: nm, [`players/${uid}/nameKey`]: key, [`players/${uid}/authKey`]: cur.authKey || cur.nameKey });
      me = { ...me, name: nm };
      await store.push('feed', { t: store.now(), kind: 'rename', who: nm, from: cur.name, coins: RULES.rename });
      emit();
      return { name: nm };
    },

    // 1등 한마디: scope = 'coins'(코인 1등) 또는 게임 id(그 게임 1등). 지금 1등인 사람만, 빈 값이면 지움
    async shout(scope, text) {
      const uid = myUid();
      const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, SHOUT_MAX);
      if (!state) throw fail('server');
      if (scope === 'coins') {
        if (!state.players[0] || state.players[0].key !== uid) throw fail('not_first');
        await store.set(`players/${uid}/msg`, t || null);
      } else {
        if (!(scope in GAMES)) throw fail('bad_game');
        const top = (state.best[scope] || [])[0];
        if (!top || top.key !== uid) throw fail('not_first');
        await store.set(`best/${scope}/${uid}/msg`, t || null);
      }
      if (t) await store.push('feed', { t: store.now(), kind: 'shout', who: me.name, game: scope === 'coins' ? '' : scope, text: t });
      return { text: t };
    },

    // 오늘의 투표 (정오에 닫힘). target 이 빈 값이면 취소
    async vote(target) {
      const uid = myUid();
      const round = roundOf(store.now());
      if (target && target === uid) throw fail('self_vote');
      if (target && !(raw.players || {})[target]) throw fail('no_target');
      await store.set(`votes/${round}/${uid}`, target || null);
    },

    // 20코인 내고 그 회차에 나를 찍은 사람 보기 (지금 회차면 마감 전까지 새로 찍는 사람도 보임)
    async reveal(round) {
      const uid = myUid();
      if (((raw.reveals || {})[round] || {})[uid]) return;
      await pay(RULES.reveal);
      try { await store.set(`reveals/${round}/${uid}`, true); } catch (ex) { await refund(RULES.reveal); throw ex; }
    },
    // 코인 선물: 내 코인에서 빼고 gifts에 남기면 받는 사람 브라우저가 가져감. 소식에 공개
    async gift(target, amount) {
      const uid = myUid();
      const n = Math.trunc(Number(amount));
      if (!Number.isFinite(n) || n < 1) throw fail('bad_amount');
      if (!target || target === uid) throw fail('self_target');
      const pl = raw.players || {};
      if (!pl[target] || isAdmin(target)) throw fail('no_target');
      await pay(n);
      const at = store.now();
      try { await store.push('gifts', { from: uid, to: target, amount: n, at }); } catch (ex) { await refund(n); throw ex; }
      await store.push('feed', { t: at, kind: 'gift', who: me.name, to: pl[target].name, coins: n });
    },
    // 세금 방식 투표 (마감 전까지 바꿀 수 있음)
    async taxVote(plan) {
      const uid = myUid();
      if (isAdmin(uid)) throw fail('admin_vote');
      if (plan !== 1 && plan !== 2) throw fail('bad_plan');
      if (store.now() >= TAX.closesAt || (raw.tax || {}).result) throw fail('closed');
      await store.set(`tax/votes/${uid}`, plan);
    },
    // 긴급 탄핵: 50코인 내고 열면 1시간 찬반 투표 (연 사람은 자동 찬성)
    async impeach(target) {
      const uid = myUid();
      if (!target || target === uid) throw fail('self_target');
      const pl = raw.players || {};
      if (!pl[target] || isAdmin(target)) throw fail('no_target');
      // 화면 상태(state)는 한 박자 늦을 수 있어서 받은 데이터(raw)로 바로 확인
      const nowT = store.now();
      const open = Object.values(raw.impeach || {}).filter((x) => x && !x.result && nowT < (x.endAt || 0));
      if (open.some((x) => x.by === uid)) throw fail('impeach_mine');
      if (open.some((x) => x.target === target)) throw fail('impeach_dup');
      await pay(RULES.impeach);
      const at = store.now();
      try { await store.push('impeach', { by: uid, target, at, endAt: at + IMPEACH_MS, votes: { [uid]: true } }); } catch (ex) { await refund(RULES.impeach); throw ex; }
      await store.push('feed', { t: at, kind: 'impeach', who: me.name, target: pl[target].name, coins: RULES.impeach });
    },
    async impeachVote(id, yes) {
      myUid();
      const x = (raw.impeach || {})[id];
      if (!x || x.result || store.now() >= (x.endAt || 0)) throw fail('closed');
      if (x.by === me.key) throw fail('impeach_own');
      await store.set(`impeach/${id}/votes/${me.key}`, !!yes);
    },

    // 대전
    myRoom,
    async createRoom(game, stake) {
      if (!(game in GAMES)) throw fail('bad_game');
      const st = Math.trunc(Number(stake));
      if (!BATTLE.stakes.includes(st)) throw fail('bad_value');
      myUid();
      if (myRoom()) throw fail('in_room');
      await pay(st);
      const at = store.now();
      try {
        const id = await store.push('rooms', { host: me.key, game, stake: st, state: 'wait', at, players: { [me.key]: { name: me.name, at } } });
        await store.push('feed', { t: at, kind: 'room', who: me.name, game, coins: st });
        return id;
      } catch (ex) { await refund(st); throw ex; }
    },
    async joinRoom(id) {
      myUid();
      const room = roomById(id);
      if (room.players.some((p) => p.uid === me.key)) return;
      if (myRoom()) throw fail('in_room');
      if (room.phase !== 'wait') throw fail('started');
      if (room.players.length >= BATTLE.max) throw fail('full');
      await pay(room.stake);
      try { await store.set(`rooms/${id}/players/${me.key}`, { name: me.name, at: store.now() }); } catch (ex) { await refund(room.stake); throw fail('started'); }
    },
    async leaveRoom(id) {
      myUid();
      const room = roomById(id);
      if (!room.players.some((p) => p.uid === me.key)) return;
      if (room.phase !== 'wait' && room.phase !== 'gone') throw fail('started');
      await leaveRoom(room);
    },
    async startRoom(id) {
      myUid();
      const room = roomById(id);
      if (room.host !== me.key) throw fail('not_host');
      if (room.phase !== 'wait') throw fail('started');
      if (room.players.length < 2) throw fail('alone');
      const a = new Uint32Array(1); crypto.getRandomValues(a);
      const startAt = store.now() + BATTLE.countdown;
      await store.update({ [`rooms/${id}/seed`]: a[0], [`rooms/${id}/startAt`]: startAt, [`rooms/${id}/endAt`]: startAt + BATTLE.limit, [`rooms/${id}/state`]: 'play' });
    },
    // 게임을 연 순간 기록 (새로고침해서 다시 하기 방지)
    async battleBegin(id) { myUid(); await store.set(`rooms/${id}/players/${me.key}/started`, true); },
    async battleLive(id, v) { myUid(); await store.set(`rooms/${id}/players/${me.key}/score`, Math.max(0, Math.floor(Number(v) || 0))); },
    async battleEnd(id, v) {
      myUid();
      const n = Math.max(0, Math.floor(Number(v) || 0));
      await store.update({ [`rooms/${id}/players/${me.key}/score`]: n, [`rooms/${id}/players/${me.key}/final`]: n, [`rooms/${id}/players/${me.key}/done`]: true });
    },
    async chat(id, text) {
      myUid();
      const t = String(text || '').trim().slice(0, CHAT_MAX);
      if (!t) throw fail('empty');
      await store.push(`rooms/${id}/chat`, { uid: me.key, who: me.name, text: t, t: store.now() });
    },

    // 관리자: admins/<uid> = true 인 사람만 (Firebase 콘솔에서 직접 넣음)
    async admin(op, { target, amount } = {}) {
      const uid = myUid();
      if (!isAdmin(uid)) throw fail('not_admin');
      const pl = raw.players || {};
      const findUid = () => { const k = nameKey(target); const hit = Object.entries(pl).find(([, p]) => p.nameKey === k); if (!hit) throw fail('no_target'); return hit[0]; };
      if (op === 'coins') {
        const t = findUid();
        await store.tx(`players/${t}/coins`, (c) => (c || 0) + Math.trunc(Number(amount) || 0));
      } else if (op === 'kick') {
        const t = findUid();
        const up = { [`players/${t}`]: null, [`names/${pl[t].nameKey}`]: null };
        for (const [k, v] of Object.entries((await store.get('names')) || {})) if (v === t) up[`names/${k}`] = null;
        for (const g of Object.keys(GAMES)) up[`best/${g}/${t}`] = null;
        await store.update(up);
      } else if (op === 'reset') {
        const up = { best: null, feed: null, votes: null, penalties: null, rooms: null, gifts: null, impeach: null, reveals: null };
        for (const k of Object.keys(pl)) Object.assign(up, { [`players/${k}/coins`]: 0, [`players/${k}/plays`]: 0, [`players/${k}/bets`]: 0 });
        await store.update(up);
      } else if (op === 'wipe') {
        await store.update({ best: null, feed: null, players: null, names: null, votes: null, penalties: null, rooms: null, gifts: null, impeach: null, reveals: null, tax: null });
      } else throw fail('bad_op');
    },
    adminHelp: 'Firebase 콘솔 → Realtime Database → 데이터에서 admins 아래에 내 uid: true 를 넣으면 관리자가 돼요',
    myUid: () => store.uid(),
  };
}
