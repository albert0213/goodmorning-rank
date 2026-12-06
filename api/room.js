// 랭킹 방 API — GET: 지금 상태 / POST: join · score · bet · admin
// 코인: 한 판 +1, 게임 1등 신기록 +100, 1코인 걸기 → 1% 확률 99코인
import { createHash, randomInt } from 'node:crypto';
import { pipe, pairs, storage, K } from './_store.js';

// 게임 id → 기록 상한 (말이 안 되는 값 막기)
const GAMES = {
  busrank: 36000, tower: 5000, zodiac: 12, stairs: 100000, magpie: 100000, alarm: 100000,
  shuttle: 100000, coffee: 100000, acorn: 100000, numbers: 1000, stroop: 100000, rope: 100000,
  lift: 100000, snake: 1000, bridge: 100000, orbit: 100000, morning: 5000,
};
const COIN = { play: 1, record: 100, bet: 1, jackpot: 99, odds: 100 }; // odds: 1/100
const PLAY_GAP = 3000; // 판 코인은 3초에 한 번까지 (연타 방지)
const MAX_PLAYERS = 30;
const FEED_LEN = 40;
const SALT = process.env.PIN_SALT || 'goodmorning-rank';

const cleanName = (s) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12);
const nameKey = (s) => cleanName(s).toLowerCase().replace(/\s/g, '');
const pinHash = (key, pin) => createHash('sha256').update(`${SALT}:${key}:${pin}`).digest('hex');
const int = (v) => parseInt(v || '0', 10) || 0;

class Fail extends Error { constructor(code, status = 400) { super(code); this.code = code; this.status = status; } }

async function readState() {
  const [p, b, f, c, pl, bt] = await pipe([
    ['HGETALL', K.players], ['HGETALL', K.best], ['LRANGE', K.feed, 0, FEED_LEN - 1],
    ['HGETALL', K.coins], ['HGETALL', K.plays], ['HGETALL', K.bets],
  ]);
  const coins = pairs(c), plays = pairs(pl), bets = pairs(bt);
  const players = Object.values(pairs(p)).map((v) => JSON.parse(v));
  const names = Object.fromEntries(players.map((x) => [x.key, x.name]));
  const best = Object.fromEntries(Object.keys(GAMES).map((g) => [g, []]));
  for (const [field, v] of Object.entries(pairs(b))) {
    const [g, key] = field.split('|');
    if (!best[g] || !names[key]) continue;
    const r = JSON.parse(v);
    best[g].push({ who: names[key], key, best: r.best, at: r.at });
  }
  for (const g of Object.keys(best)) best[g].sort((a, z) => z.best - a.best || a.at - z.at);
  const firsts = {};
  for (const g of Object.keys(best)) if (best[g][0]) firsts[best[g][0].key] = (firsts[best[g][0].key] || 0) + 1;
  return {
    storage,
    now: Date.now(),
    rules: COIN,
    players: players
      .map(({ name, key, at }) => ({ name, key, at, coins: int(coins[key]), plays: int(plays[key]), bets: int(bets[key]), firsts: firsts[key] || 0 }))
      .sort((a, z) => z.coins - a.coins || z.firsts - a.firsts || a.at - z.at),
    best,
    feed: (f || []).map((x) => JSON.parse(x)),
  };
}

async function auth(name, pin, { must = true } = {}) {
  const key = nameKey(name);
  if (!key) throw new Fail('no_name');
  if (!/^\d{4}$/.test(String(pin || ''))) throw new Fail('bad_pin');
  const [raw] = await pipe([['HGET', K.players, key]]);
  const rec = raw ? JSON.parse(raw) : null;
  if (must && !rec) throw new Fail('no_player', 403);
  if (rec && rec.pin !== pinHash(key, pin)) throw new Fail('wrong_pin', 403);
  return { key, rec };
}

const feedOps = (ev) => [['LPUSH', K.feed, JSON.stringify(ev)], ['LTRIM', K.feed, 0, FEED_LEN - 1]];

async function join({ name, pin }) {
  const nm = cleanName(name);
  const { key, rec } = await auth(nm, pin, { must: false });
  if (rec) return { me: { name: rec.name, key } };
  const [all] = await pipe([['HGETALL', K.players]]);
  if (Object.keys(pairs(all)).length >= MAX_PLAYERS) throw new Fail('full');
  const at = Date.now();
  await pipe([
    ['HSET', K.players, key, JSON.stringify({ name: nm, key, pin: pinHash(key, pin), at })],
    ...feedOps({ t: at, kind: 'join', who: nm }),
  ]);
  return { me: { name: nm, key }, joined: true };
}

// 한 판 끝: 판 코인 +1, 내 최고면 기록 저장, 방 1등 기록을 넘으면 +100
async function score({ name, pin, game, value }) {
  if (!(game in GAMES)) throw new Fail('bad_game');
  const v = Math.floor(Number(value));
  if (!Number.isFinite(v) || v < 1 || v > GAMES[game]) throw new Fail('bad_value');
  const { key, rec } = await auth(name, pin);
  const [lastRaw] = await pipe([['HGET', K.last, key]]);
  const at = Date.now();
  const playCoin = at - int(lastRaw) >= PLAY_GAP ? COIN.play : 0;
  const before = await readState();
  const board = before.best[game];
  const mine = board.find((x) => x.key === key);
  const prev = mine ? mine.best : 0;
  const top = board[0];
  const isNew = v > prev;
  const record = !top || v > top.best; // 방 1등 신기록
  const earned = playCoin + (record ? COIN.record : 0);
  const ops = [['HSET', K.last, key, at], ['HINCRBY', K.plays, key, 1]];
  if (earned) ops.push(['HINCRBY', K.coins, key, earned]);
  let rank = mine ? board.indexOf(mine) + 1 : 0;
  if (isNew) {
    const after = [...board.filter((x) => x.key !== key), { key, best: v, at }].sort((a, z) => z.best - a.best || a.at - z.at);
    rank = after.findIndex((x) => x.key === key) + 1;
    ops.push(['HSET', K.best, `${game}|${key}`, JSON.stringify({ best: v, at })]);
    ops.push(...feedOps({ t: at, kind: record ? 'record' : 'best', who: rec.name, game, value: v, rank, beat: record && top && top.key !== key ? top.who : '', coins: record ? COIN.record : 0 }));
  }
  await pipe(ops);
  return { prev, best: Math.max(v, prev), value: v, isNew, record, rank, earned, playCoin, beat: record && top && top.key !== key ? top.who : '', state: await readState() };
}

// 1코인 걸기: 1% 확률로 99코인
async function bet({ name, pin }) {
  const { key, rec } = await auth(name, pin);
  const [left] = await pipe([['HINCRBY', K.coins, key, -COIN.bet]]);
  if (left < 0) { await pipe([['HINCRBY', K.coins, key, COIN.bet]]); throw new Fail('no_coin'); }
  const win = randomInt(COIN.odds) === 0;
  const ops = [['HINCRBY', K.bets, key, 1]];
  if (win) ops.push(['HINCRBY', K.coins, key, COIN.jackpot], ...feedOps({ t: Date.now(), kind: 'jackpot', who: rec.name, coins: COIN.jackpot }));
  const res = await pipe(ops);
  return { win, coins: win ? res[1] : left, state: await readState() };
}

async function admin({ key, op, target, amount }) {
  const ADMIN = process.env.ADMIN_KEY || '';
  if (!ADMIN || key !== ADMIN) throw new Fail('not_admin', 403);
  if (op === 'reset') { await pipe([['DEL', K.best, K.feed, K.coins, K.plays, K.bets, K.last]]); return {}; }
  if (op === 'wipe') { await pipe([['DEL', K.best, K.feed, K.coins, K.plays, K.bets, K.last, K.players]]); return {}; }
  const tk = nameKey(target);
  if (op === 'kick') {
    const fields = Object.keys(GAMES).map((g) => `${g}|${tk}`);
    await pipe([['HDEL', K.players, tk], ['HDEL', K.best, ...fields], ['HDEL', K.coins, tk], ['HDEL', K.plays, tk], ['HDEL', K.bets, tk], ['HDEL', K.last, tk]]);
    return {};
  }
  if (op === 'coins') { await pipe([['HINCRBY', K.coins, tk, Math.trunc(Number(amount) || 0)]]); return {}; }
  throw new Fail('bad_op');
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  try {
    if (req.method === 'GET') {
      // 여러 명이 동시에 물어봐도 Redis는 2초에 한 번만 읽게 (Vercel CDN 캐시)
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Vercel-CDN-Cache-Control', 'max-age=2');
      res.end(JSON.stringify(await readState()));
      return;
    }
    if (req.method !== 'POST') throw new Fail('method', 405);
    res.setHeader('Cache-Control', 'no-store');
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    let out;
    if (body.action === 'join') out = await join(body);
    else if (body.action === 'score') out = await score(body);
    else if (body.action === 'bet') out = await bet(body);
    else if (body.action === 'admin') out = await admin(body);
    else throw new Fail('bad_action');
    if (!out.state) out.state = await readState();
    res.end(JSON.stringify({ ok: true, ...out }));
  } catch (ex) {
    res.statusCode = ex.status || 500;
    res.end(JSON.stringify({ ok: false, code: ex.code || 'server', msg: ex.code ? undefined : String(ex.message || ex) }));
  }
}
