// Firebase 백엔드: Realtime Database(실시간) + Authentication(닉네임+PIN → 이메일/비밀번호)
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getDatabase, ref, onValue, query, limitToLast, get, set, push, update, runTransaction } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

export const RULES = { play: 1, record: 100, bet: 1, jackpot: 99, odds: 100 };
const GAMES = {
  busrank: 36000, tower: 5000, zodiac: 12, stairs: 100000, magpie: 100000, alarm: 100000,
  shuttle: 100000, coffee: 100000, acorn: 100000, numbers: 1000, stroop: 100000, rope: 100000,
  lift: 100000, snake: 1000, bridge: 100000, orbit: 100000, morning: 5000,
};
const PLAY_GAP = 3000;
const MAX_PLAYERS = 30;
const FEED_LEN = 40;

const fail = (code) => { const e = new Error(code); e.code = code; return e; };
const cleanName = (s) => String(s || '').replace(/[\u0000-\u001f<>.#$/[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12);
const nameKey = (s) => cleanName(s).toLowerCase().replace(/\s/g, '');
async function emailOf(key) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`gm-rank:${key}`));
  return `u${[...new Uint8Array(buf)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('')}@players.example.com`;
}
const pass = (pin) => `gm-rank-${pin}`;
const roll = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % RULES.odds === 0; };
const authErr = (ex) => {
  const c = String(ex && ex.code || '');
  if (c.includes('network')) return fail('net');
  if (c.includes('too-many-requests')) return fail('too_many');
  if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found')) return fail('wrong_pin');
  if (c.includes('operation-not-allowed') || c.includes('configuration-not-found')) return fail('auth_off');
  return fail('server');
};

// 화면에 쓰는 상태 모양으로 정리 (로컬 서버와 같은 모양)
function buildState(pl, bs, fd, admins) {
  const players = Object.entries(pl || {}).filter(([, p]) => p && p.name).map(([uid, p]) => ({
    name: p.name, key: uid, at: p.at || 0, coins: p.coins || 0, plays: p.plays || 0, bets: p.bets || 0, firsts: 0,
  }));
  const names = Object.fromEntries(players.map((p) => [p.key, p]));
  const best = Object.fromEntries(Object.keys(GAMES).map((g) => [g, []]));
  for (const [g, rows] of Object.entries(bs || {})) {
    if (!best[g]) continue;
    for (const [uid, r] of Object.entries(rows || {})) if (names[uid] && r) best[g].push({ who: names[uid].name, key: uid, best: r.best, at: r.at || 0 });
    best[g].sort((a, z) => z.best - a.best || a.at - z.at);
    if (best[g][0]) names[best[g][0].key].firsts++;
  }
  players.sort((a, z) => z.coins - a.coins || z.firsts - a.firsts || a.at - z.at);
  const feed = Object.values(fd || {}).filter((x) => x && x.t).sort((a, z) => z.t - a.t);
  return { storage: 'firebase', now: Date.now(), rules: RULES, players, best, feed, admins: admins || {} };
}

export function createBackend(config) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = getDatabase(app);
  let me = null;
  let onState = () => {};
  let onStatus = () => {};
  const raw = { players: null, best: null, feed: null, admins: null };
  let loaded = 0;
  const emit = () => { if (loaded >= 3) onState(buildState(raw.players, raw.best, raw.feed, raw.admins)); };

  // 로그인 상태 복원
  let readyDone;
  const ready = new Promise((ok) => { readyDone = ok; });
  onAuthStateChanged(auth, async (u) => {
    if (!u) { me = null; readyDone(); emit(); return; }
    try {
      const snap = await get(ref(db, `players/${u.uid}`));
      if (snap.exists()) me = { name: snap.val().name, key: u.uid };
      else if (!joining && !(me && me.key === u.uid)) me = null; // 관리자가 지운 사람: 다시 입장하면 됨
    } catch { /* 오프라인: 다음에 */ }
    readyDone();
    emit();
  });
  let joining = false;

  async function myPlayer() {
    const u = auth.currentUser;
    if (!u || !me) throw fail('no_player');
    return u.uid;
  }

  return {
    kind: 'firebase',
    me: () => me,
    ready,
    start(stateCb, statusCb) {
      onState = stateCb; onStatus = statusCb;
      const seen = {};
      const sub = (path, q, key) => onValue(q || ref(db, path), (s) => { if (!seen[key]) { seen[key] = 1; loaded++; } raw[key] = s.val() || {}; emit(); }, () => onStatus(false));
      sub('players', null, 'players');
      sub('best', null, 'best');
      sub('feed', query(ref(db, 'feed'), limitToLast(FEED_LEN)), 'feed');
      onValue(ref(db, 'admins'), (s) => { raw.admins = s.val() || {}; emit(); }, () => {});
      onValue(ref(db, '.info/connected'), (s) => onStatus(!!s.val()));
    },
    setSlow() {},
    async join(name, pin) {
      const nm = cleanName(name);
      const key = nameKey(nm);
      if (!key) throw fail('no_name');
      if (!/^\d{4}$/.test(String(pin || ''))) throw fail('bad_pin');
      const email = await emailOf(key);
      joining = true;
      try {
        const owner = (await get(ref(db, `names/${key}`))).val();
        let cred;
        if (owner) {
          try { cred = await signInWithEmailAndPassword(auth, email, pass(pin)); } catch (ex) { throw authErr(ex); }
        } else {
          if (Object.keys(raw.players || {}).length >= MAX_PLAYERS) throw fail('full');
          try { cred = await createUserWithEmailAndPassword(auth, email, pass(pin)); } catch (ex) {
            // 계정은 있는데 이름표만 지워진 경우(관리자가 지움) → 같은 PIN이면 다시 살림
            if (!String(ex.code || '').includes('email-already-in-use')) throw authErr(ex);
            try { cred = await signInWithEmailAndPassword(auth, email, pass(pin)); } catch (ex2) { throw authErr(ex2); }
          }
        }
        const uid = cred.user.uid;
        const ps = await get(ref(db, `players/${uid}`));
        let joined = false;
        if (!ps.exists()) {
          const at = Date.now();
          await set(ref(db, `names/${key}`), uid).catch(() => { throw fail('taken'); });
          await set(ref(db, `players/${uid}`), { name: nm, nameKey: key, at, coins: 0, plays: 0, bets: 0, lastPlay: 0 });
          await push(ref(db, 'feed'), { t: at, kind: 'join', who: nm });
          joined = true;
        }
        me = { name: ps.exists() ? ps.val().name : nm, key: uid };
        emit();
        return { me, joined };
      } catch (ex) {
        if (!me && auth.currentUser) await signOut(auth).catch(() => {});
        throw ex.code ? ex : fail('server');
      } finally { joining = false; }
    },
    async logout() { me = null; await signOut(auth); emit(); },

    // 한 판 끝: 판 코인 +1(3초에 한 번), 내 최고면 기록, 방 1등 기록을 넘으면 +100
    async score(game, value) {
      if (!(game in GAMES)) throw fail('bad_game');
      const v = Math.floor(Number(value));
      if (!Number.isFinite(v) || v < 1 || v > GAMES[game]) throw fail('bad_value');
      const uid = await myPlayer();
      const boardSnap = await get(ref(db, `best/${game}`));
      const rows = Object.entries(boardSnap.val() || {}).filter(([k]) => raw.players && raw.players[k]).map(([k, r]) => ({ key: k, best: r.best, at: r.at || 0, who: raw.players[k].name }))
        .sort((a, z) => z.best - a.best || a.at - z.at);
      const mineRow = rows.find((x) => x.key === uid);
      const prev = mineRow ? mineRow.best : 0;
      const top = rows[0];
      const record = !top || v > top.best;
      const isNew = v > prev;
      const at = Date.now();
      let playCoin = 0;
      const tx = await runTransaction(ref(db, `players/${uid}`), (p) => {
        if (!p) return p;
        playCoin = at - (p.lastPlay || 0) >= PLAY_GAP ? RULES.play : 0;
        p.coins = (p.coins || 0) + playCoin + (record ? RULES.record : 0);
        p.plays = (p.plays || 0) + 1;
        p.lastPlay = at;
        return p;
      });
      if (!tx.committed || !tx.snapshot.exists()) throw fail('no_player');
      let rank = mineRow ? rows.indexOf(mineRow) + 1 : 0;
      const beat = record && top && top.key !== uid ? top.who : '';
      if (isNew) {
        const after = [...rows.filter((x) => x.key !== uid), { key: uid, best: v, at }].sort((a, z) => z.best - a.best || a.at - z.at);
        rank = after.findIndex((x) => x.key === uid) + 1;
        await set(ref(db, `best/${game}/${uid}`), { best: v, at });
        await push(ref(db, 'feed'), { t: at, kind: record ? 'record' : 'best', who: me.name, game, value: v, rank, beat, coins: record ? RULES.record : 0 });
      }
      return { prev, best: Math.max(v, prev), value: v, isNew, record, rank, earned: playCoin + (record ? RULES.record : 0), playCoin, beat };
    },

    // 1코인 걸기: 1% 확률로 99코인
    async bet() {
      const uid = await myPlayer();
      const win = roll();
      let broke = false;
      const tx = await runTransaction(ref(db, `players/${uid}`), (p) => {
        if (!p) return p;
        if ((p.coins || 0) < RULES.bet) { broke = true; return; }
        broke = false;
        p.coins = p.coins - RULES.bet + (win ? RULES.jackpot : 0);
        p.bets = (p.bets || 0) + 1;
        return p;
      });
      if (broke || !tx.committed) throw fail('no_coin');
      if (win) await push(ref(db, 'feed'), { t: Date.now(), kind: 'jackpot', who: me.name, coins: RULES.jackpot });
      return { win, coins: tx.snapshot.val().coins };
    },

    // 관리자: admins/<내 uid> = true 인 사람만 (Firebase 콘솔에서 직접 넣음)
    async admin(op, { target, amount } = {}) {
      const uid = await myPlayer();
      if (!(raw.admins || {})[uid]) throw fail('not_admin');
      const pl = raw.players || {};
      const findUid = () => { const k = nameKey(target); const hit = Object.entries(pl).find(([, p]) => p.nameKey === k); if (!hit) throw fail('no_target'); return hit[0]; };
      if (op === 'coins') {
        const t = findUid();
        await runTransaction(ref(db, `players/${t}/coins`), (c) => Math.max(0, (c || 0) + Math.trunc(Number(amount) || 0)));
      } else if (op === 'kick') {
        const t = findUid();
        const up = { [`players/${t}`]: null, [`names/${pl[t].nameKey}`]: null };
        for (const g of Object.keys(GAMES)) up[`best/${g}/${t}`] = null;
        await update(ref(db), up);
      } else if (op === 'reset') {
        const up = { best: null, feed: null };
        for (const k of Object.keys(pl)) Object.assign(up, { [`players/${k}/coins`]: 0, [`players/${k}/plays`]: 0, [`players/${k}/bets`]: 0 });
        await update(ref(db), up);
      } else if (op === 'wipe') {
        const up = { best: null, feed: null, players: null, names: null };
        await update(ref(db), up);
      } else throw fail('bad_op');
      return {};
    },
    adminHelp: 'Firebase 콘솔 → Realtime Database → 데이터에서 admins 아래에 내 uid: true 를 넣으면 관리자가 돼요',
    myUid: () => (auth.currentUser ? auth.currentUser.uid : ''),
  };
}
