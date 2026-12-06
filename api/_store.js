// 저장소: Upstash Redis (Vercel 마켓플레이스) REST. 환경 변수가 없으면 메모리(개발용, 껐다 켜면 사라짐).
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
const PFX = process.env.ROOM_PREFIX || 'rg';

export const storage = URL_ && TOKEN ? 'redis' : 'memory';
export const K = {
  players: `${PFX}:players`, best: `${PFX}:best`, feed: `${PFX}:feed`,
  coins: `${PFX}:coins`, plays: `${PFX}:plays`, last: `${PFX}:lastplay`, bets: `${PFX}:bets`,
};

// 메모리 저장소: Redis 명령 몇 개만 흉내
const mem = globalThis.__rgMem || (globalThis.__rgMem = new Map());
function memRun([cmd, key, ...a]) {
  const c = cmd.toUpperCase();
  if (c === 'HGETALL') return Object.entries(mem.get(key) || {}).flat();
  if (c === 'HGET') return (mem.get(key) || {})[a[0]] ?? null;
  if (c === 'HSET') { const o = mem.get(key) || {}; for (let i = 0; i < a.length; i += 2) o[a[i]] = String(a[i + 1]); mem.set(key, o); return a.length / 2; }
  if (c === 'HINCRBY') { const o = mem.get(key) || {}; o[a[0]] = String((parseInt(o[a[0]] || '0', 10)) + parseInt(a[1], 10)); mem.set(key, o); return parseInt(o[a[0]], 10); }
  if (c === 'HDEL') { const o = mem.get(key) || {}; let n = 0; for (const f of a) if (f in o) { delete o[f]; n++; } return n; }
  if (c === 'LPUSH') { const l = mem.get(key) || []; for (const v of a) l.unshift(String(v)); mem.set(key, l); return l.length; }
  if (c === 'LTRIM') { const l = mem.get(key) || []; mem.set(key, l.slice(+a[0], +a[1] + 1)); return 'OK'; }
  if (c === 'LRANGE') { const l = mem.get(key) || []; const end = +a[1] < 0 ? l.length : +a[1] + 1; return l.slice(+a[0], end); }
  if (c === 'DEL') { let n = 0; for (const k of [key, ...a]) if (mem.delete(k)) n++; return n; }
  throw new Error('unsupported ' + c);
}

// 여러 명령을 한 번에. 결과 배열을 돌려준다.
export async function pipe(cmds) {
  if (storage === 'memory') return cmds.map(memRun);
  const r = await fetch(`${URL_}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmds),
  });
  if (!r.ok) throw new Error(`redis ${r.status}`);
  const out = await r.json();
  return out.map((x) => { if (x.error) throw new Error(x.error); return x.result; });
}

export const pairs = (arr) => { const o = {}; for (let i = 0; i + 1 < (arr || []).length; i += 2) o[arr[i]] = arr[i + 1]; return o; };
