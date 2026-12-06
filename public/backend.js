// 연아샘 랭킹 — 데이터 규칙 (저장소 어댑터 위에서 돎: store-firebase.js 또는 store-mock.js)
// 코인: 한 판 +1 · 게임 1등 신기록 +100 · 1코인 걸기(1% 99코인) · 매일 정오 투표 최다득표 -100
export const RULES = { play: 1, record: 100, bet: 1, jackpot: 99, odds: 100, penalty: 100 };
export const NAME_MAX = 5;
export const TEXT_MAX = 500;
const GAMES = {
  busrank: 36000, tower: 5000, zodiac: 12, stairs: 100000, magpie: 100000, alarm: 100000,
  shuttle: 100000, coffee: 100000, acorn: 100000, numbers: 1000, stroop: 100000, rope: 100000,
  lift: 100000, snake: 1000, bridge: 100000, orbit: 100000, morning: 5000,
};
const PLAY_GAP = 3000;
const MAX_PLAYERS = 30;
const FEED_LEN = 40;
const POSTS_LEN = 60;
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

// 투표 회차: 정오(한국 시간)에 닫힘. 회차 이름 = 닫히는 날짜
export function roundOf(t) {
  const d = new Date(t + KST);
  let day = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  if (d.getUTCHours() >= 12) day += 86400e3;
  return new Date(day).toISOString().slice(0, 10);
}
export const closeAt = (round) => Date.parse(`${round}T12:00:00+09:00`);

function tally(votes) {
  const t = {};
  for (const target of Object.values(votes || {})) if (typeof target === 'string') t[target] = (t[target] || 0) + 1;
  return t;
}

export function createBackend(store) {
  let me = null;
  let onState = () => {};
  let onStatus = () => {};
  const raw = { players: null, best: null, feed: null, admins: null, posts: null, comments: null, votes: null, penalties: null };
  const NEED = ['players', 'best', 'feed', 'posts', 'votes', 'penalties'];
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
    const players = Object.entries(pl).filter(([, p]) => p && p.name).map(([uid, p]) => ({
      name: p.name, key: uid, at: p.at || 0, rawCoins: p.coins || 0,
      coins: (p.coins || 0) - (penCount[uid] || 0) * RULES.penalty,
      plays: p.plays || 0, bets: p.bets || 0, firsts: 0, penalties: penCount[uid] || 0,
    }));
    const byKey = Object.fromEntries(players.map((p) => [p.key, p]));
    const best = Object.fromEntries(Object.keys(GAMES).map((g) => [g, []]));
    for (const [g, rows] of Object.entries(raw.best || {})) {
      if (!best[g]) continue;
      for (const [uid, r] of Object.entries(rows || {})) if (byKey[uid] && r) best[g].push({ who: byKey[uid].name, key: uid, best: r.best, at: r.at || 0 });
      best[g].sort((a, z) => z.best - a.best || a.at - z.at);
      if (best[g][0]) byKey[best[g][0].key].firsts++;
    }
    players.sort((a, z) => z.coins - a.coins || z.firsts - a.firsts || a.at - z.at);
    const feed = Object.values(raw.feed || {}).filter((x) => x && x.t).sort((a, z) => z.t - a.t);
    const cm = raw.comments || {};
    const posts = Object.entries(raw.posts || {}).filter(([, p]) => p && p.text).map(([id, p]) => ({
      id, uid: p.uid, who: p.who, text: p.text, t: p.t || 0,
      likes: Object.keys(p.likes || {}), comments: Object.entries(cm[id] || {}).filter(([, c]) => c && c.text).map(([cid, c]) => ({ id: cid, ...c })).sort((a, b) => a.t - b.t),
    })).sort((a, b) => b.t - a.t);
    const round = roundOf(now);
    const votes = (raw.votes || {})[round] || {};
    const vote = { round, closesAt: closeAt(round), tally: tally(votes), voters: Object.keys(votes).length, mine: me ? votes[me.key] || '' : '' };
    state = { storage: store.kind, now, rules: RULES, players, best, feed, posts, vote, penalties: penLog, admins: raw.admins || {} };
    return state;
  }
  let emitT = 0;
  const emit = () => {
    if (NEED.some((k) => raw[k] === null)) return;
    clearTimeout(emitT);
    emitT = setTimeout(() => { onState(build()); settle(); }, 0);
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
      sub('players'); sub('best'); sub('feed', { last: FEED_LEN }); sub('posts', { last: POSTS_LEN });
      sub('comments'); sub('votes'); sub('penalties'); sub('admins');
      store.onConnected((on) => onStatus(on));
      // 정오가 지나면 화면 회차 갱신 + 정산
      setInterval(() => { if (state && roundOf(store.now()) !== state.vote.round) emit(); }, 15000);
    },
    async join(name, pin) {
      const nm = cleanName(name);
      const key = nameKey(nm);
      if (!key) throw fail('no_name');
      if (!/^\d{4}$/.test(String(pin || ''))) throw fail('bad_pin');
      const email = await emailOf(key);
      joining = true;
      try {
        const owner = await store.get(`names/${key}`);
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
          await store.set(`players/${uid}`, { name: nm, nameKey: key, at, coins: 0, plays: 0, bets: 0, lastPlay: 0 });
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
      const rows = Object.entries((await store.get(`best/${game}`)) || {}).filter(([k]) => pl[k]).map(([k, r]) => ({ key: k, best: r.best, at: r.at || 0, who: pl[k].name }))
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
        await store.set(`best/${game}/${uid}`, { best: v, at });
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

    // 오늘의 투표 (정오에 닫힘). target 이 빈 값이면 취소
    async vote(target) {
      const uid = myUid();
      const round = roundOf(store.now());
      if (target && target === uid) throw fail('self_vote');
      if (target && !(raw.players || {})[target]) throw fail('no_target');
      await store.set(`votes/${round}/${uid}`, target || null);
    },

    // 커뮤니티
    async post(text) {
      const uid = myUid();
      const t = String(text || '').trim().slice(0, TEXT_MAX);
      if (!t) throw fail('empty');
      await store.push('posts', { uid, who: me.name, text: t, t: store.now() });
    },
    async deletePost(id) {
      const uid = myUid();
      const p = (raw.posts || {})[id];
      if (!p || (p.uid !== uid && !isAdmin(uid))) throw fail('not_mine');
      await store.update({ [`posts/${id}`]: null, [`comments/${id}`]: null });
    },
    async like(id) {
      const uid = myUid();
      const p = (raw.posts || {})[id];
      if (!p) return;
      await store.set(`posts/${id}/likes/${uid}`, (p.likes || {})[uid] ? null : true);
    },
    async comment(postId, text) {
      const uid = myUid();
      const t = String(text || '').trim().slice(0, TEXT_MAX);
      if (!t) throw fail('empty');
      if (!(raw.posts || {})[postId]) throw fail('gone');
      await store.push(`comments/${postId}`, { uid, who: me.name, text: t, t: store.now() });
    },
    async deleteComment(postId, id) {
      const uid = myUid();
      const c = ((raw.comments || {})[postId] || {})[id];
      if (!c || (c.uid !== uid && !isAdmin(uid))) throw fail('not_mine');
      await store.remove(`comments/${postId}/${id}`);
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
        for (const g of Object.keys(GAMES)) up[`best/${g}/${t}`] = null;
        await store.update(up);
      } else if (op === 'reset') {
        const up = { best: null, feed: null, votes: null, penalties: null };
        for (const k of Object.keys(pl)) Object.assign(up, { [`players/${k}/coins`]: 0, [`players/${k}/plays`]: 0, [`players/${k}/bets`]: 0 });
        await store.update(up);
      } else if (op === 'wipe') {
        await store.update({ best: null, feed: null, players: null, names: null, votes: null, penalties: null, posts: null, comments: null });
      } else throw fail('bad_op');
    },
    adminHelp: 'Firebase 콘솔 → Realtime Database → 데이터에서 admins 아래에 내 uid: true 를 넣으면 관리자가 돼요',
    myUid: () => store.uid(),
  };
}
