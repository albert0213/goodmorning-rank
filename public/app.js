// 연아샘 랭킹 — 랭킹 게임 + 코인 + 투표 + 커뮤니티
import { openGame } from './games.js';
import { GAME_ICONS } from './icons.js';
import { FIREBASE_CONFIG } from './config.js';
import { createBackend, cleanName, NAME_MAX, CHAT_MAX, SHOUT_MAX, BATTLE, TAX } from './backend.js';

const $ = (sel, el = document) => el.querySelector(sel);
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
  return el;
}
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* 무시 */ } },
};
const sess = {
  get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* 무시 */ } },
};

/* ================= 게임 목록 ================= */
const sec = (n) => `${(n / 10).toFixed(1)}초`;
const GAMES = [
  ['orbit', '빙글빙글', 'orbit', '개', '탭해서 방향 바꿔 햇님 먹기 · 빨간 알람에 닿으면 끝'],
  ['rope', '줄넘기', 'rope', '번', '줄이 발밑에 올 때 탭해서 넘기 · 한 번 걸리면 끝'],
  ['acorn', '도토리 피하기', 'acorn', '개', '좌우로 움직여 떨어지는 도토리 피하기 · 3번 맞으면 끝'],
  ['stroop', '연아샘 색깔 맞히기', 'stroop', '개', '글자 말고 글자 색 고르기 · 갈수록 시간이 짧아져요'],
  ['alarm', '아침 진료 알람 끄기', 'alarm', '개', '울리는 알람을 탭해서 끄기 · 3번 놓치면 끝'],
  ['magpie', '까치 날리기', 'magpie', '개', '탭해서 날아 건물 사이 틈 지나기 · 지날수록 빨라져요'],
  ['morning', '연아샘 10 만들기', 'morning', '개', '드래그로 묶어 숫자 합 10 만들기 · 2분 동안 지운 치아 수'],
  ['stairs', '치과병원 계단 오르기', 'stairs', '계단', '다음 계단 방향을 골라 오르기 · 시간 막대가 갈수록 빨리 줄어요'],
  ['busrank', '신촌 버스 피하기', 'bus', sec, '좌우로 차선 바꿔 버스 피하기 · 부딪힐 때까지 버틴 시간 (0.1초 단위)'],
  ['tower', '치과대학 쌓기', 'tower', '층', '탭해서 층 내려놓기 · 무너질 때까지 높이'],
  ['zodiac', '별 잇기', 'star', '개', '반짝인 순서대로 별 탭 · 최대 12단계'],
  ['shuttle', '셔틀 타이밍', 'shuttle', '번', '정류장 칸에 들어왔을 때 탭해서 세우기 · 갈수록 빨라져요'],
  ['coffee', '아아 따르기', 'coffee', '잔', '꾹 눌러 따르고 노란 칸에서 손 떼기 · 넘치면 끝'],
  ['numbers', '진료 번호표 순서대로', 'numbers', '단계', '흩어진 번호를 1부터 순서대로 탭 · 단계마다 하나씩 늘어요'],
  ['lift', '리프팅', 'lift', '번', '떨어지는 공을 탭해서 띄우기 · 바닥에 닿으면 끝'],
  ['snake', '김밥 꼬리잡기', 'snake', '개', '김밥 먹고 길어지기 · 벽이나 꼬리에 닿으면 끝'],
  ['bridge', '백양로 다리 놓기', 'bridge', '칸', '꾹 눌러 막대 늘이고 떼서 다리 놓기 · 모자라거나 넘치면 끝'],
].map(([id, name, icon, unit, desc]) => ({ id, name, icon, desc, fmt: typeof unit === 'function' ? unit : (n) => `${n}${unit}` }));
const G = Object.fromEntries(GAMES.map((g) => [g.id, g]));
const icon = (id, cls = 'g-ico') => { const el = h('span', { class: cls, 'aria-hidden': 'true' }); el.innerHTML = GAME_ICONS[id] || ''; return el; };

// 이빨 얼굴 (로고)
const TOOTH = `<g class="head"><path d="M50 22 C42 12 20 8 15 26 C11 40 18 52 22 62 C26 74 25 90 33 92 C41 94 42 76 45 70 C47 65 53 65 55 70 C58 76 59 94 67 92 C75 90 74 74 78 62 C82 52 89 40 85 26 C80 8 58 12 50 22 Z" fill="#fff" stroke="#0E1B3D" stroke-width="4.6" stroke-linejoin="round"/><g class="feat"><circle cx="27" cy="49" r="4.5" fill="#F7A8B8"/><circle cx="73" cy="49" r="4.5" fill="#F7A8B8"/><path d="M30 41 Q36 32 42 41 M58 41 Q64 32 70 41" fill="none" stroke="#0E1B3D" stroke-width="4.2" stroke-linecap="round"/><path d="M39 50 Q50 52 61 50 Q59 62 50 62.5 Q41 62 39 50 Z" fill="#EA5A47" stroke="#0E1B3D" stroke-width="3.6" stroke-linejoin="round"/></g></g>`;
const toothSvg = () => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 100 100'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = TOOTH; return s; };
$('#logo').innerHTML = TOOTH;
$('#logo').addEventListener('click', (e) => { const l = e.currentTarget; l.classList.remove('boing'); void l.getBoundingClientRect(); l.classList.add('boing'); });

/* ================= 상태 ================= */
const TABS = [['dash', '홈'], ['games', '게임'], ['vote', '정치'], ['battle', '대전'], ['gacha', '뽑기']];
const S = {
  data: null,
  me: null, // { name, key }
  tab: TABS.some(([t]) => t === sess.get('rg:tab')) ? sess.get('rg:tab') : 'dash',
  pick: G[sess.get('rg:pick')] ? sess.get('rg:pick') : GAMES[0].id,
  msg: {},
  online: true,
  seenFeed: null,
  gacha: { busy: false, last: null },
  joinMsg: '',
  playing: false,
  drafts: {},
  // 대전: 고른 게임·판돈, 연 게임, 마지막으로 들어갔던 방(결과 보여 주기용)
  battle: { game: null, stake: 10, opened: {}, playing: '', handle: null, last: sess.get('rg:lastRoom') || '' },
  gameHandle: null,
  busy: {},
  err: {},
  pol: {},
};
const myKey = () => (S.me ? S.me.key : '');
const mine = () => (S.data && S.me ? S.data.players.find((p) => p.key === myKey()) : null);
const nameOf = (uid) => ((S.data && S.data.players.find((p) => p.key === uid)) || {}).name || '(나감)';

/* ================= 백엔드 (?mock 이면 이 브라우저 안의 가짜 저장소) ================= */
const params = new URLSearchParams(location.search);
const storeImpl = params.has('mock')
  ? (await import('./store-mock.js')).createStore()
  : (await import('./store-firebase.js')).createStore(FIREBASE_CONFIG);
const backend = createBackend(storeImpl);
if (params.has('mock')) Object.assign(window, { __mock: storeImpl, __be: backend });
const ERR = {
  no_name: '닉네임을 적어 주세요', bad_pin: 'PIN은 숫자 4자리예요', wrong_pin: 'PIN이 달라요 (처음 정한 PIN으로)',
  full: '방이 꽉 찼어요', no_player: '등록 정보가 없어요. 다시 입장해 주세요', no_coin: '코인이 모자라요',
  bad_value: '기록이 이상해요', bad_game: '없는 게임이에요', not_admin: '관리자가 아니에요', net: '인터넷 연결을 확인해 주세요',
  too_many: '시도가 너무 많아요. 잠시 뒤 다시 해 주세요', auth_off: 'Firebase에서 이메일/비밀번호 로그인을 켜 주세요',
  taken: '방금 다른 사람이 쓴 닉네임이에요', no_target: '그런 닉네임이 없어요', self_vote: '나는 뽑을 수 없어요',
  empty: '내용을 적어 주세요', no_room: '없어진 방이에요', in_room: '이미 들어가 있는 대전 방이 있어요', started: '이미 시작한 방이에요',
  not_host: '방장만 시작할 수 있어요', alone: '2명 이상 모여야 시작해요',
  same_name: '지금 이름과 같아요', name_taken: '이미 누가 쓰는 닉네임이에요', not_first: '지금 1등만 남길 수 있어요',
  bad_amount: '코인 수를 확인해 주세요', self_target: '나는 고를 수 없어요', impeach_mine: '내가 연 탄핵이 아직 진행 중이에요',
  impeach_dup: '그 사람은 이미 탄핵 투표 중이에요', impeach_own: '내가 연 탄핵은 자동으로 찬성이에요', closed: '이미 끝난 투표예요', admin_vote: '관리자는 투표하지 않아요', bad_plan: '1안이나 2안을 골라 주세요',
};
const errText = (ex) => ERR[ex && ex.code] || '잠시 뒤 다시 해 주세요';

function take(state) {
  if (!state) return;
  const prevFeed = S.seenFeed;
  S.data = state;
  S.me = backend.me();
  // 남이 만든 새 소식은 토스트로
  const topFeed = state.feed[0] ? state.feed[0].t : 0;
  if (prevFeed != null) {
    for (const ev of state.feed.filter((x) => x.t > prevFeed).reverse()) {
      if (S.me && ev.who === S.me.name) continue;
      if (['record', 'jackpot', 'join', 'penalty', 'room', 'battle', 'rename', 'shout', 'gift', 'impeach', 'impeached'].includes(ev.kind)) toast(feedText(ev));
    }
  }
  S.seenFeed = Math.max(prevFeed || 0, topFeed);
  render();
  battleTick();
}
backend.start(take, (on) => { if (S.online !== on) { S.online = on; renderStatus(); } if (on) flushPend(); });
backend.ready.then(() => { S.me = backend.me(); render(); });

/* 못 보낸 기록은 저장해 두고 다시 보냄 */
const readPend = () => { try { return JSON.parse(store.get('rg:pend') || '[]'); } catch { return []; } };
const writePend = (q) => store.set('rg:pend', JSON.stringify(q));
let flushing = false;
async function flushPend() {
  if (flushing || !backend.me()) return;
  const q = readPend();
  if (!q.length) return;
  flushing = true;
  try {
    while (q.length) {
      try { await backend.score(q[0].game, q[0].value); } catch (ex) { if (ex.code === 'net' || ex.code === 'server') break; }
      q.shift();
      writePend(q);
    }
  } finally { flushing = false; }
}

/* ================= 입장 ================= */
async function join(name, pin) {
  S.joinMsg = '';
  try {
    const r = await backend.join(name, pin);
    S.me = r.me;
    cache.join = null;
    render();
    toast(r.joined ? `<b>${esc(r.me.name)}</b>님 환영해요! 게임 한 판마다 1코인` : `<b>${esc(r.me.name)}</b>님 다시 왔어요`);
  } catch (ex) { S.joinMsg = errText(ex); render(); }
}
async function logout() { await backend.logout(); S.me = null; S.renaming = false; for (const k of Object.keys(cache)) if (k.startsWith('sh:') || k === 'rename') delete cache[k]; render(); }

/* ================= 게임 ================= */
function play(id) {
  const g = G[id];
  if (!g || !S.me) return;
  S.playing = true;
  S.gameHandle = openGame(id, {
    onRunEnd: async (value) => {
      let text = '';
      try {
        const r = await backend.score(id, value);
        text = runText(g, r);
        if (r.record) { toast(`<b>1등 신기록!</b> ${esc(g.name)} ${esc(g.fmt(r.value))} · +${r.earned}코인 · 1등 한마디를 남겨 보세요`); text += ' · 아래에서 1등 한마디를 남겨 보세요'; }
      } catch (ex) {
        if (ex.code === 'net' || ex.code === 'server') { const q = readPend(); q.push({ game: id, value, at: Date.now() }); writePend(q); text = `${g.fmt(value)} · 연결되면 자동으로 올려요`; }
        else text = errText(ex);
      }
      S.msg[id] = text;
    },
    onClose: () => { S.playing = false; S.gameHandle = null; render(); },
  });
}
function runText(g, r) {
  const coin = r.earned ? ` · +${r.earned}코인` : '';
  if (r.record) return `1등 신기록 ${g.fmt(r.value)}${r.beat ? ` · ${r.beat}님을 제쳤어요` : ''}${coin}`;
  if (r.isNew) return `내 신기록 ${g.fmt(r.value)} · 지금 ${r.rank}등${coin}`;
  return `${g.fmt(r.value)} · 내 최고 ${g.fmt(r.best)}${coin}`;
}

/* ================= 코인 뽑기 ================= */
async function gacha() {
  if (S.gacha.busy || !S.me) return;
  S.gacha.busy = true;
  S.gacha.last = null;
  render();
  const wait = new Promise((ok) => setTimeout(ok, 700));
  try {
    const r = await backend.bet();
    await wait;
    S.gacha.last = r.win ? 'win' : 'lose';
    if (r.win) toast('<b>당첨!</b> 1% 확률을 뚫고 +99코인');
  } catch (ex) {
    await wait;
    S.gacha.last = 'err:' + errText(ex);
  }
  S.gacha.busy = false;
  render();
}

/* 버튼 하나짜리 동작: 누르는 동안 막고, 실패하면 그 자리에 메시지 */
async function act(key, fn) {
  if (S.busy[key]) return;
  S.busy[key] = true;
  S.err[key] = '';
  render();
  try { await fn(); } catch (ex) { S.err[key] = errText(ex); }
  S.busy[key] = false;
  render();
}

/* ================= 그리기 ================= */
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function toast(html) {
  const el = h('div', { class: 'toast' });
  el.innerHTML = html;
  $('#toasts').append(el);
  setTimeout(() => el.remove(), 4200);
  while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove();
}
function ago(t) {
  const s = Math.max(0, Math.round((storeImpl.now() - t) / 1000));
  if (s < 60) return '방금';
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  return `${Math.floor(s / 86400)}일 전`;
}
function left(ms) {
  if (ms <= 0) return '곧 마감';
  const s = Math.floor(ms / 1000);
  const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
  return hh ? `${hh}시간 ${mm}분 남음` : `${mm}분 ${String(ss).padStart(2, '0')}초 남음`;
}
// 회차 이름: 'YYYY-MM-DD' = 그날 낮 12시 마감, 'YYYY-MM-DDn' = 그날 밤 12시 마감
const roundLabel = (r) => `${Number(r.slice(5, 7))}/${Number(r.slice(8, 10))} ${r.endsWith('n') ? '밤' : '낮'} 12시`;
function feedText(ev) {
  const g = G[ev.game];
  if (ev.kind === 'join') return `<b>${esc(ev.who)}</b>님이 들어왔어요`;
  if (ev.kind === 'tax') return `세금 투표 결과 <b>${ev.plan}안</b> 확정 (1안 ${ev.v1}표 · 2안 ${ev.v2}표) · 총 ${ev.coins}코인 걷힘`;
  if (ev.kind === 'gift') return `<b>${esc(ev.who)}</b>님이 <b>${esc(ev.to)}</b>님에게 ${ev.coins}코인 선물`;
  if (ev.kind === 'impeach') return `<b>${esc(ev.who)}</b>님이 <b>${esc(ev.target)}</b>님 탄핵 투표를 열었어요 · 1시간 · 정치 탭에서 찬반 투표`;
  if (ev.kind === 'impeached') return ev.passed
    ? `<b>${esc(ev.who)}</b>님 탄핵 가결 (찬성 ${ev.yes} · 반대 ${ev.no}) · -${ev.coins}코인`
    : `<b>${esc(ev.who)}</b>님 탄핵 부결 (찬성 ${ev.yes} · 반대 ${ev.no}) · 연 사람 ${esc(ev.by)}님 -${ev.coins}코인`;
  if (ev.kind === 'shout') return `<b>${esc(ev.who)}</b>님 (${ev.game ? `${esc(g ? g.name : '')} 1등` : '코인 1등'}) 한마디: “${esc(ev.text)}”`;
  if (ev.kind === 'rename') return `<b>${esc(ev.from)}</b>님이 이름을 <b>${esc(ev.who)}</b>(으)로 바꿨어요 · -${ev.coins}코인`;
  if (ev.kind === 'jackpot') return `<b>${esc(ev.who)}</b>님 코인 뽑기 1% 당첨 · +${ev.coins}코인`;
  if (ev.kind === 'room') return `<b>${esc(ev.who)}</b>님이 대전 방을 열었어요 · ${esc(g ? g.name : '')} · 판돈 ${ev.coins}코인`;
  if (ev.kind === 'battle') return `<b>${esc(ev.who)}</b>님 ${esc(g ? g.name : '')} 대전 승리 (${ev.n}명, ${esc(g ? g.fmt(ev.value) : ev.value)}) · +${ev.coins}코인`;
  if (ev.kind === 'penalty') return `<b>${esc(ev.who)}</b>님 투표 최다득표 (${ev.votes}표) · -${ev.coins}코인`;
  if (ev.kind === 'record') return `<b>${esc(ev.who)}</b>님 ${esc(g ? g.name : '')} 1등 신기록 ${esc(g ? g.fmt(ev.value) : ev.value)}${ev.beat ? ` · ${esc(ev.beat)}님 제침` : ''} · +${ev.coins}코인`;
  return `<b>${esc(ev.who)}</b>님 ${esc(g ? g.name : '')} 내 신기록 ${esc(g ? g.fmt(ev.value) : ev.value)} · ${ev.rank}등`;
}
function renderStatus() {
  const d = S.data;
  $('#status').replaceChildren(
    d ? `참가자 ${d.players.length}명 · ` : '',
    h('span', { class: 'live' + (S.online ? '' : ' off') }, h('i'), S.online ? '실시간' : '연결 끊김'),
  );
  $('#crowd').replaceChildren(...(d ? d.players : []).slice().sort((a, b) => a.at - b.at).map((p) => {
    const li = h('li', { class: p.key === myKey() ? 'me' : '' });
    li.append(toothSvg(), p.name);
    return li;
  }));
}
function rankRow(i, who, pts, sub, isMe, cls = '', shout = '') {
  return h('li', { class: (i < 3 ? `top top${i + 1}` : '') + (isMe ? ' me' : '') + (cls ? ` ${cls}` : '') },
    h('span', { class: 'rank' }, String(i + 1)),
    h('span', { class: 'who' }, h('span', { class: 'nm' }, who), sub ? h('span', { class: 'sub2' }, sub) : null, shout ? h('span', { class: 'shout' }, `“${shout}”`) : null),
    h('span', { class: 'pts' }, pts));
}
// 입력 중이면 다시 그리기를 미뤘다가 손을 떼면 그림
let dirty = false;
const typing = () => { const a = document.activeElement; return a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && $('#main').contains(a) && !a.closest('.join, .admin, .chat, .rnbox, .shbox'); };
document.addEventListener('focusout', () => setTimeout(() => { if (dirty && !typing()) render(); }, 0));
function render() {
  renderStatus();
  if (typing()) { dirty = true; return; }
  dirty = false;
  const main = $('#main');
  const d = S.data;
  const kids = [];
  if (d) kids.push(taxNotice());
  if (d && d.storage === 'mock') kids.push(h('p', { class: 'warnbar' }, '테스트 모드(?mock): 이 브라우저 안에서만 저장돼요'));
  if (!S.me) kids.push(joinCard());
  if (S.me) kids.push(tabsBar());
  if (!d) { kids.push(h('p', { class: 'muted' }, S.online ? '불러오는 중…' : '서버에 연결할 수 없어요. 잠시 뒤 다시 시도해요.')); setKids(main, kids); return; }
  const tab = S.me ? S.tab : 'dash';
  if (tab === 'dash') kids.push(...dashView());
  if (tab === 'games') kids.push(...gamesView());
  if (tab === 'vote') kids.push(...voteView());
  if (tab === 'battle') kids.push(...battleView());
  if (tab === 'gacha') kids.push(gachaView());
  if (location.hash === '#admin') kids.push(adminCard());
  setKids(main, kids.filter(Boolean));
}
// 같은 노드는 제자리에 두고(입력 중인 칸 포커스 유지) 나머지만 갈아끼움
function setKids(box, kids) {
  for (const el of [...box.children]) if (!kids.includes(el)) el.remove();
  kids.forEach((k, i) => { if (box.children[i] !== k) box.insertBefore(k, box.children[i] || null); });
}
function setTab(id) { S.tab = id; sess.set('rg:tab', id); render(); }
function tabsBar() {
  const d = S.data;
  const noVote = d && S.me && !d.amAdmin && (!d.vote.mine || d.impeach.some((x) => x.open && x.by !== myKey() && x.mine === undefined));
  const inRoom = backend.myRoom();
  const open = d ? d.rooms.filter((r) => r.phase === 'wait' && !r.players.some((p) => p.uid === myKey())).length : 0;
  const badge = { battle: inRoom ? '●' : open ? String(open) : '', vote: noVote ? '!' : '' };
  return h('div', { class: 'tabs', role: 'tablist', 'aria-label': '화면 고르기' }, ...TABS.map(([id, name]) =>
    h('button', { type: 'button', role: 'tab', 'aria-selected': String(S.tab === id), onclick: () => setTab(id) }, name, badge[id] ? h('span', { class: 'tab-new' }, badge[id]) : null)));
}
// 입력칸: 쓰던 내용은 drafts에 남겨 둠
function draftInput(tag, key, props) {
  const el = h(tag, { ...props });
  el.value = S.drafts[key] || '';
  el.addEventListener('input', () => { S.drafts[key] = el.value; const c = el.parentElement && el.parentElement.querySelector('.count'); if (c) c.textContent = `${el.value.length}/${props.maxlength || ''}`; });
  return el;
}

const cache = {};
// 닉네임 칸: 한글 입력 중(조합 중)에 maxlength로 자르면 폰 키보드에서 마지막 글자가 깨져서, 조합이 끝난 뒤에 자름
function nameField(props) {
  const el = h('input', { class: 'field', autocomplete: 'off', autocapitalize: 'off', placeholder: `최대 ${NAME_MAX}글자`, ...props });
  const clip = () => { const v = cleanName(el.value); if (v !== el.value) el.value = v; };
  el.addEventListener('input', (e) => { if (!e.isComposing) clip(); });
  el.addEventListener('compositionend', () => setTimeout(clip, 0));
  el.addEventListener('blur', clip);
  return [el, clip];
}
// 1등 한마디: 지금 1등인 사람에게만 보임. 순위표 1등 줄과 실시간 소식에 나옴
function shoutForm(scope, cur, title) {
  const ck = `sh:${scope}`;
  let c = cache[ck];
  if (!c) {
    const input = h('input', { class: 'field', autocomplete: 'off', enterkeyhint: 'send', placeholder: '1등 소감, 도발, 아무 말이나' });
    const count = h('span', { class: 'count' });
    const clip = () => { if (input.value.length > SHOUT_MAX) input.value = input.value.slice(0, SHOUT_MAX); count.textContent = `${input.value.length}/${SHOUT_MAX}`; };
    input.addEventListener('input', (e) => { if (!e.isComposing) clip(); else count.textContent = `${input.value.length}/${SHOUT_MAX}`; });
    input.addEventListener('compositionend', () => setTimeout(clip, 0));
    const msg = h('p', { class: 'g-msg' });
    const btn = h('button', { class: 'btn sun', type: 'submit' });
    const go = async (e) => {
      e.preventDefault(); clip();
      btn.disabled = true; c.saving = true; msg.textContent = '';
      try {
        const r = await backend.shout(scope, input.value);
        input.value = r.text; clip(); input.blur();
        msg.className = 'g-msg good'; msg.textContent = r.text ? '남겼어요!' : '지웠어요';
      } catch (ex) { msg.className = 'g-msg bad'; msg.textContent = errText(ex); } finally { btn.disabled = false; c.saving = false; }
    };
    const el = h('form', { class: 'card2 shbox', onsubmit: go },
      h('div', { class: 'card2-head' }, h('h3', {}, title), h('span', { class: 'chip-s' }, '1등만')),
      h('div', { class: 'row' }, input, btn),
      h('p', { class: 'muted small' }, count, ' · 순위표 1등 줄에 보여요. 1등을 뺏기면 안 보여요. 비우고 누르면 지워져요.'),
      msg);
    c = cache[ck] = { el, input, btn, clip, cur: null, saving: false };
  }
  // 같은 칸을 계속 씀(입력 중 포커스·안내 메시지 유지). 저장된 값이 바뀌면 쓰는 중이 아닐 때만 칸을 맞춤
  if (c.cur !== cur) {
    c.cur = cur;
    if (!c.saving && document.activeElement !== c.input) { c.input.value = cur || ''; c.clip(); }
  }
  c.btn.textContent = cur ? '고치기' : '남기기';
  return c.el;
}
// 이름 바꾸기 (50코인)
function renameCard(me) {
  const cost = S.data.rules.rename;
  if (!cache.rename) {
    const [name, clip] = nameField({ id: 'rn-name', enterkeyhint: 'done' });
    const msg = h('p', { class: 'g-msg bad' });
    const btn = h('button', { class: 'btn sun', type: 'submit' }, '바꾸기');
    const go = async (e) => {
      e.preventDefault(); clip();
      const nm = cleanName(name.value);
      if (!nm) { msg.textContent = ERR.no_name; return; }
      if (!confirm(`${cost}코인을 내고 '${nm}'(으)로 이름을 바꿀까요?`)) return;
      btn.disabled = true; msg.textContent = '';
      try {
        await backend.rename(nm);
        name.value = ''; S.renaming = false; cache.rename = null;
        toast(`이름을 <b>${esc(nm)}</b>(으)로 바꿨어요 · -${cost}코인`);
        render();
      } catch (ex) { msg.textContent = errText(ex); } finally { btn.disabled = false; }
    };
    cache.rename = h('form', { class: 'card2 rnbox', onsubmit: go },
      h('div', { class: 'card2-head' }, h('h3', {}, '이름 바꾸기'), h('span', { class: 'chip-s red' }, `-${cost}코인`)),
      h('label', {}, `새 닉네임 (최대 ${NAME_MAX}글자)`, name),
      h('p', { class: 'muted' }, 'PIN은 그대로예요. 다음부터 새 이름(또는 옛 이름)과 같은 PIN으로 들어오면 돼요. 대전 방에 들어가 있을 땐 못 바꿔요.'),
      msg,
      h('div', { class: 'row' },
        h('button', { class: 'btn', type: 'button', onclick: () => { S.renaming = false; cache.rename = null; render(); } }, '취소'),
        btn));
  }
  cache.rename.querySelector('button[type=submit]').disabled = me.coins < cost;
  cache.rename.querySelector('button[type=submit]').textContent = me.coins < cost ? `${cost}코인 필요` : '바꾸기';
  return cache.rename;
}
function joinCard() {
  if (cache.join) { cache.joinMsg.textContent = S.joinMsg; return cache.join; }
  const [name, clip] = nameField({ id: 'j-name', enterkeyhint: 'next' });
  const pin = h('input', { class: 'field', id: 'j-pin', type: 'tel', inputmode: 'numeric', pattern: '[0-9]*', autocomplete: 'off', enterkeyhint: 'go', placeholder: '숫자 4자리' });
  pin.addEventListener('input', () => { const v = pin.value.replace(/\D/g, '').slice(0, 4); if (v !== pin.value) pin.value = v; });
  const go = (e) => { e.preventDefault(); clip(); join(name.value, pin.value.replace(/\D/g, '')); };
  cache.join = h('form', { class: 'card2 join', onsubmit: go },
    h('div', { class: 'card2-head' }, h('h3', {}, '입장하기'), h('span', { class: 'chip-s' }, '처음이면 바로 등록')),
    h('label', {}, `닉네임 (최대 ${NAME_MAX}글자)`, name),
    h('label', {}, 'PIN', pin),
    h('p', { class: 'muted' }, '처음 들어오면 이 닉네임과 PIN으로 등록돼요. 다른 기기에서도 같은 닉네임·PIN으로 들어오면 이어서 해요.'),
    (cache.joinMsg = h('p', { class: 'g-msg bad' }, S.joinMsg)),
    h('button', { class: 'btn sun big', type: 'submit' }, '입장'));
  return cache.join;
}

function dashView() {
  const d = S.data;
  const out = [];
  const me = mine();
  if (me) {
    const rank = d.players.indexOf(me) + 1;
    out.push(h('section', { class: 'card2 mycoin' },
      h('span', { class: 'coin' }, 'C'),
      h('span', { class: 'num' }, `${me.coins.toLocaleString()}코인`),
      h('span', { class: 'sub' }, `전체 ${rank}등 · 게임 ${me.plays}판 · 1등 게임 ${me.firsts}개${me.penalties ? ` · 벌점 ${me.penalties}회` : ''} `,
        h('button', { class: 'linkbtn', type: 'button', onclick: () => { S.renaming = !S.renaming; cache.rename = null; render(); } }, '이름 바꾸기'), ' ',
        h('button', { class: 'linkbtn', type: 'button', onclick: () => { if (confirm('이 기기에서 로그아웃할까요?')) logout(); } }, '로그아웃'))));
    if (S.renaming) out.push(renameCard(me));
    if (rank === 1) out.push(shoutForm('coins', me.msg, '코인 1등 한마디'));
  } else if (S.me && d.amAdmin) {
    out.push(h('section', { class: 'card2 mycoin adm' },
      h('span', { class: 'sub' }, `관리자 계정(${S.me.name})이라 순위·참가자 목록·소식에 안 보여요 `,
        h('button', { class: 'linkbtn', type: 'button', onclick: () => { location.hash = '#admin'; } }, '관리자 메뉴'), ' ',
        h('button', { class: 'linkbtn', type: 'button', onclick: () => { if (confirm('이 기기에서 로그아웃할까요?')) logout(); } }, '로그아웃'))));
  }
  const r = d.rules;
  out.push(h('section', { class: 'card2' },
    h('div', { class: 'card2-head' }, h('h3', {}, '코인 순위'),
      h('div', { class: 'rules' }, h('span', { class: 'chip-s' }, `한 판 +${r.play}`), h('span', { class: 'chip-s' }, `1등 신기록 +${r.record}`), h('span', { class: 'chip-s' }, `뽑기 ${100 / r.odds}% ${r.jackpot}`), h('span', { class: 'chip-s red' }, `투표·탄핵 -${r.penalty}`))),
    d.players.length
      ? h('ol', { class: 'board coins' }, ...d.players.map((p, i) => rankRow(i, p.name, `${p.coins.toLocaleString()}코인`,
        `1등 ${p.firsts}개 · ${p.plays}판 · 뽑기 ${p.bets}번${p.penalties ? ` · 벌점 ${p.penalties}회` : ''}`, p.key === myKey(), p.coins < 0 ? 'neg' : '', i === 0 ? p.msg : '')))
      : h('p', { class: 'muted' }, '아직 아무도 없어요. 첫 번째로 입장해 보세요!')));
  if (S.me) out.push(voteMini());
  out.push(h('section', { class: 'card2' },
    h('div', { class: 'card2-head' }, h('h3', {}, '게임별 순위'), h('span', { class: 'muted' }, '누르면 바로 그 게임으로')),
    h('div', { class: 'gboards' }, ...GAMES.map((g) => {
      const list = d.best[g.id] || [];
      return h('button', { type: 'button', class: 'gcard', onclick: () => { if (!S.me) return; S.pick = g.id; sess.set('rg:pick', g.id); setTab('games'); scrollTo({ top: 0, behavior: 'smooth' }); } },
        h('h4', {}, icon(g.icon), g.name),
        list.length ? h('ol', { class: 'board' }, ...list.slice(0, 3).map((x, i) => rankRow(i, x.who, g.fmt(x.best), null, x.key === myKey(), '', i === 0 ? x.msg : ''))) : h('p', { class: 'empty' }, '아직 기록 없음'));
    }))));
  out.push(feedCard());
  return out;
}
function voteMini() {
  const v = S.data.vote;
  const top = Object.entries(v.tally).sort((a, b) => b[1] - a[1])[0];
  return h('button', { type: 'button', class: 'card2 votemini', onclick: () => setTab('vote') },
    h('span', { class: 'vm-t' }, `투표 · ${roundLabel(v.round)} 마감`),
    h('span', { class: 'vm-s' }, top ? `지금 1위 ${nameOf(top[0])} ${top[1]}표 · ` : '아직 표 없음 · ', h('span', { 'data-left': v.closesAt }, left(v.closesAt - storeImpl.now()))),
    h('span', { class: 'vm-go' }, v.mine ? `내 표: ${nameOf(v.mine)}` : '투표하러 가기'));
}
function feedCard() {
  const d = S.data;
  const label = { join: '입장', record: '1등', best: '신기록', jackpot: '당첨', penalty: '벌점', room: '대전', battle: '승리', rename: '이름', shout: '한마디', gift: '선물', impeach: '탄핵', impeached: '탄핵', tax: '세금' };
  return h('section', { class: 'card2' },
    h('div', { class: 'card2-head' }, h('h3', {}, '실시간 소식')),
    d.feed.length ? h('ul', { class: 'feed' }, ...d.feed.slice(0, 20).map((ev) => {
      const t = h('span');
      t.innerHTML = feedText(ev);
      return h('li', { class: ev.kind }, h('span', { class: 'ic' }, label[ev.kind] || ''), t, h('span', { class: 'tm' }, ago(ev.t)));
    })) : h('p', { class: 'muted' }, '아직 소식이 없어요'));
}

function gamesView() {
  const d = S.data;
  const g = G[S.pick];
  const list = d.best[g.id] || [];
  const myRec = list.find((x) => x.key === myKey());
  const top = list[0];
  const tiles = h('div', { class: 'gm-pick', role: 'tablist', 'aria-label': '랭킹 게임 고르기' }, ...GAMES.map((x) => {
    const b = (d.best[x.id] || []).find((y) => y.key === myKey());
    const lead = (d.best[x.id] || [])[0];
    return h('button', { type: 'button', role: 'tab', class: 'gm-tile' + (x.id === S.pick ? ' on' : ''), 'aria-selected': String(x.id === S.pick), onclick: () => { S.pick = x.id; sess.set('rg:pick', x.id); render(); } },
      icon(x.icon), h('span', { class: 't' }, h('b', {}, x.name), h('span', {}, `내 최고 ${b ? x.fmt(b.best) : '-'}`)),
      lead && lead.key === myKey() ? h('em', {}, '1등') : null);
  }));
  const msg = S.msg[g.id] || '';
  const card = h('section', { class: 'card2 gen' },
    h('div', { class: 'card2-head' }, h('h3', {}, icon(g.icon), `${g.name} 랭킹`), h('span', { class: 'chip-s' }, '한 판 +1 · 1등 신기록 +100')),
    h('p', { class: 'muted' }, g.desc),
    h('p', { class: 'st-me' }, `${top ? `방 최고 ${g.fmt(top.best)} (${top.who})` : '아직 기록 없음 · 첫 기록이 1등'} · 내 최고 ${myRec ? g.fmt(myRec.best) : '-'}`),
    h('button', { class: 'btn sun big', type: 'button', onclick: () => play(g.id) }, '도전'),
    msg ? h('p', { class: 'g-msg' + (/신기록|코인/.test(msg) ? ' good' : '') }, msg) : null,
    top && top.key === myKey() ? shoutForm(g.id, top.msg, `${g.name} 1등 한마디`) : null,
    list.length ? h('ol', { class: 'board' }, ...list.map((x, i) => rankRow(i, x.who, g.fmt(x.best), ago(x.at), x.key === myKey(), '', i === 0 ? x.msg : ''))) : null);
  return [tiles, card];
}

/* ================= 투표 ================= */
function voteView() {
  const d = S.data;
  const v = d.vote;
  const r = d.rules;
  const me = mine();
  const rows = d.players.map((p) => ({ p, n: v.tally[p.key] || 0 })).sort((a, b) => b.n - a.n || a.p.name.localeCompare(b.p.name));
  const max = Math.max(1, ...rows.map((x) => x.n));
  const forMe = v.tally[myKey()] || 0;
  const revealBtn = (round) => h('button', { type: 'button', class: 'btn small', disabled: !!S.busy.rv || !me || me.coins < r.reveal,
    onclick: () => { if (confirm(`${r.reveal}코인을 내고 ${roundLabel(round)} 회차에 나를 찍은 사람을 볼까요?`)) act('rv', () => backend.reveal(round)); } }, `${r.reveal}코인 내고 보기`);
  const card = h('section', { class: 'card2 vote' },
    h('div', { class: 'card2-head' }, h('h3', {}, '투표'), h('span', { class: 'chip-s red' }, `최다득표 -${r.penalty}코인`)),
    h('p', { class: 'muted' }, `하루 2번, 낮 12시와 밤 12시에 마감돼요. 가장 많이 뽑힌 사람은 코인 ${r.penalty}개를 잃어요. 동점이면 모두 잃어요. 마감 전에는 표를 바꿀 수 있어요. 누가 누구를 찍었는지는 비밀이에요.`),
    h('p', { class: 'vt-left' }, `${roundLabel(v.round)} 마감 · `, h('b', { 'data-left': v.closesAt }, left(v.closesAt - storeImpl.now())), ` · ${v.voters}명 투표`),
    me ? h('div', { class: 'reveal' },
      h('span', {}, `나를 찍은 사람 ${forMe}명`),
      v.revealed ? h('b', {}, v.who.length ? v.who.join(', ') : '아직 없음') : forMe ? revealBtn(v.round) : null) : null,
    S.err.rv ? h('p', { class: 'g-msg bad' }, S.err.rv) : null,
    S.err.vote ? h('p', { class: 'g-msg bad' }, S.err.vote) : null,
    h('ol', { class: 'vlist' }, ...rows.map(({ p, n }) => {
      const self = p.key === myKey();
      const picked = v.mine === p.key;
      return h('li', { class: (picked ? 'picked' : '') + (self ? ' self' : '') },
        h('span', { class: 'vn' }, p.name, self ? h('em', {}, '나') : null),
        h('span', { class: 'vbar' }, h('i', { style: `width:${(n / max) * 100}%` })),
        h('span', { class: 'vc' }, `${n}표`),
        self || !me ? h('span', { class: 'vbtn' }) : h('button', { type: 'button', class: 'btn small vbtn' + (picked ? ' sun' : ''), disabled: !!S.busy.vote, onclick: () => act('vote', () => backend.vote(picked ? '' : p.key)) }, picked ? '내 선택' : '뽑기'));
    })));
  const hist = h('section', { class: 'card2' },
    h('div', { class: 'card2-head' }, h('h3', {}, '지난 결과')),
    d.penalties.length ? h('ul', { class: 'feed hist' }, ...d.penalties.slice(0, 14).map((x) => h('li', { class: x.targets.length ? 'penalty' : '' },
      h('span', { class: 'ic' }, roundLabel(x.round)),
      h('span', {}, x.targets.length ? `${x.targets.map((t) => t.name).join(', ')} · ${x.targets[0].votes}표 · -${r.penalty}코인` : '표 없음',
        x.forMe ? h('span', { class: 'who-me' }, `나를 찍은 사람 ${x.forMe}명: `, x.revealed ? h('b', {}, x.who.join(', ')) : revealBtn(x.round)) : null),
      h('span', { class: 'tm' }, `${x.total}표`)))) : h('p', { class: 'muted' }, '아직 마감된 투표가 없어요'));
  return [card, impeachCard(), giftCard(), hist];
}
// 고르기 칸: 나·관리자 빼고 참가자. 고른 값은 S.pol 에 남겨서 다시 그려도 유지
function pickPerson(key) {
  const sel = h('select', { class: 'field sm', 'aria-label': '사람 고르기' }, h('option', { value: '' }, '사람 고르기'),
    ...S.data.players.filter((p) => p.key !== myKey()).map((p) => h('option', { value: p.key }, p.name)));
  sel.value = S.pol[key] || '';
  sel.addEventListener('change', () => { S.pol[key] = sel.value; });
  return sel;
}
/* ================= 공지: 세금 투표 (맨 위) ================= */
const TAX_PLANS = [
  [1, '1안 · 순위별 누진세', `1등 80% · 2등 70% · 3등 60% · 4등 50% · 5등 40% · 6등 30% · 7등 20% · 8등 10% · 9등 0% · 10등·11등은 걷은 세금에서 ${TAX.grant}코인씩 지원`],
  [2, '2안 · 일괄 50%', '모두 가진 코인의 50%를 세금으로 내요'],
];
function taxNotice() {
  const d = S.data;
  const t = d.tax;
  const now = storeImpl.now();
  if (t.result && now - t.result.at > 3 * 86400e3) return null;
  const me = mine();
  const canVote = !!(me && !d.amAdmin && t.open);
  const total = t.v1 + t.v2;
  const plans = h('div', { class: 'tax-plans' }, ...TAX_PLANS.map(([n, title, desc]) => {
    const votes = n === 1 ? t.v1 : t.v2;
    const win = t.result && t.result.plan === n;
    return h('div', { class: 'tax-plan' + (t.mine === n ? ' picked' : '') + (win ? ' win' : '') },
      h('div', { class: 'tax-pt' }, h('b', {}, title), h('span', { class: 'tax-n' }, `${t.result ? (n === 1 ? t.result.v1 : t.result.v2) : votes}표`)),
      h('p', {}, desc),
      canVote ? h('button', { type: 'button', class: 'btn small' + (t.mine === n ? ' sun' : ''), disabled: !!S.busy.tax, onclick: () => act('tax', () => backend.taxVote(n)) }, t.mine === n ? '내 선택' : `${n}안에 투표`) : null,
      win ? h('span', { class: 'chip-s' }, '확정') : null);
  }));
  let status;
  if (t.result) {
    const r = t.myRow;
    const mineTxt = !r ? '' : r.amount < 0 ? ` · 나(${r.rank}등): 세금 ${-r.amount}코인` : r.amount > 0 ? ` · 나(${r.rank}등): ${r.amount}코인 지원받음` : ` · 나(${r.rank}등): 세금 없음`;
    status = h('p', { class: 'tax-st' }, h('b', {}, `결과: ${t.result.plan}안 확정`), ` (1안 ${t.result.v1}표 · 2안 ${t.result.v2}표${t.result.v1 === t.result.v2 ? ' · 동점이라 2안' : ''})${mineTxt}`);
  } else if (t.open) {
    status = h('p', { class: 'tax-st' }, '오늘 18:00 마감 · ', h('b', { 'data-left': t.closesAt }, left(t.closesAt - now)), ` · ${total}명 투표 · 다수결, 동점이면 2안 · 마감 전까지 바꿀 수 있어요`);
  } else status = h('p', { class: 'tax-st' }, '투표 마감 · 결과 집계 중…');
  const rows = t.rows ? Object.entries(t.rows).map(([uid, x]) => ({ name: nameOf(uid), ...x })).sort((a, b) => a.rank - b.rank) : null;
  return h('section', { class: 'notice tax', role: 'region', 'aria-label': '공지' },
    h('div', { class: 'notice-h' }, h('span', { class: 'chip-s red' }, '공지'), h('h3', {}, '세금을 한 번 걷습니다')),
    h('p', { class: 'muted' }, '코인 인플레이션이 너무 심해서 세금을 한 번 걷어요. 걷는 방식은 투표 다수결로 정해요. 등수와 세금은 마감 순간 코인 기준이에요.'),
    plans, status,
    S.err.tax ? h('p', { class: 'g-msg bad' }, S.err.tax) : null,
    !me && t.open ? h('p', { class: 'muted small' }, '입장하면 투표할 수 있어요') : null,
    rows && rows.length ? h('details', { class: 'tax-rows' }, h('summary', {}, '전체 세금 내역'),
      h('ul', {}, ...rows.map((x) => h('li', {}, h('span', {}, `${x.rank}등 ${x.name}`), h('span', { class: 'muted' }, `${x.coins}코인`), h('b', {}, x.amount < 0 ? `-${-x.amount}` : x.amount > 0 ? `+${x.amount}` : '0'))))) : null);
}
function impeachCard() {
  const d = S.data;
  const r = d.rules;
  const me = mine();
  const now = storeImpl.now();
  const open = d.impeach.filter((x) => x.open);
  const done = d.impeach.filter((x) => x.result).slice(0, 5);
  const myOpen = open.some((x) => x.by === myKey());
  return h('section', { class: 'card2 pol' },
    h('div', { class: 'card2-head' }, h('h3', {}, '긴급 탄핵'), h('span', { class: 'chip-s red' }, `열기 ${r.impeach}코인`)),
    h('p', { class: 'muted' }, `${r.impeach}코인을 내고 한 명을 지목하면 ${r.impeachMinutes}분 동안 찬반 투표가 열려요. 찬성이 반대보다 많고 ${r.impeachMin}표 이상이면 가결: 대상은 코인 ${r.penalty}개를 잃고, 연 사람은 ${r.impeach}코인을 돌려받아요. 부결이면 연 사람의 ${r.impeach}코인은 사라져요.`),
    open.length ? h('ul', { class: 'imp' }, ...open.map((x) => {
      const mineOpen = x.by === myKey();
      return h('li', {},
        h('div', { class: 'imp-t' }, h('b', {}, `${x.targetName} 탄핵`), h('span', { class: 'muted' }, ` · ${x.byName}님이 엶 · 남은 시간 `), h('b', { 'data-left': x.endAt }, left(x.endAt - now))),
        h('div', { class: 'imp-v' },
          h('span', { class: 'imp-c' }, `찬성 ${x.yes} · 반대 ${x.no}`),
          mineOpen || !me ? h('span', { class: 'muted small' }, mineOpen ? '내가 열었어요 (찬성)' : '') : h('span', { class: 'imp-b' },
            h('button', { type: 'button', class: 'btn small' + (x.mine === true ? ' sun' : ''), disabled: !!S.busy.iv, onclick: () => act('iv', () => backend.impeachVote(x.id, true)) }, '찬성'),
            h('button', { type: 'button', class: 'btn small' + (x.mine === false ? ' sun' : ''), disabled: !!S.busy.iv, onclick: () => act('iv', () => backend.impeachVote(x.id, false)) }, '반대'))));
    })) : h('p', { class: 'muted small' }, '지금 진행 중인 탄핵이 없어요'),
    S.err.iv ? h('p', { class: 'g-msg bad' }, S.err.iv) : null,
    me ? h('div', { class: 'row pol-row' }, pickPerson('imp'),
      h('button', { type: 'button', class: 'btn sun', disabled: !!S.busy.im || myOpen || me.coins < r.impeach, onclick: () => {
        const t = S.pol.imp; if (!t) { S.err.im = '탄핵할 사람을 골라 주세요'; render(); return; }
        if (confirm(`${r.impeach}코인을 내고 ${nameOf(t)}님 탄핵 투표를 열까요? 부결되면 ${r.impeach}코인은 돌려받지 못해요.`)) act('im', async () => { await backend.impeach(t); S.pol.imp = ''; });
      } }, myOpen ? '내 탄핵 진행 중' : me.coins < r.impeach ? `${r.impeach}코인 필요` : '탄핵 열기')) : null,
    S.err.im ? h('p', { class: 'g-msg bad' }, S.err.im) : null,
    done.length ? h('ul', { class: 'feed hist' }, ...done.map((x) => h('li', { class: x.result.passed ? 'penalty' : '' },
      h('span', { class: 'ic' }, x.result.passed ? '가결' : '부결'),
      h('span', {}, `${x.targetName} 탄핵 · ${x.byName}님이 엶 · 찬성 ${x.result.yes} · 반대 ${x.result.no}`),
      h('span', { class: 'tm' }, ago(x.result.at || x.endAt))))) : null);
}
function giftCard() {
  const me = mine();
  if (!me) return null;
  const amt = h('input', { class: 'field sm', type: 'tel', inputmode: 'numeric', pattern: '[0-9]*', placeholder: '코인', 'aria-label': '보낼 코인' });
  amt.value = S.pol.amt || '';
  amt.addEventListener('input', () => { const v = amt.value.replace(/\D/g, '').slice(0, 6); if (v !== amt.value) amt.value = v; S.pol.amt = v; });
  return h('section', { class: 'card2 pol' },
    h('div', { class: 'card2-head' }, h('h3', {}, '코인 선물'), h('span', { class: 'chip-s' }, '모두에게 공개')),
    h('p', { class: 'muted' }, `내 코인을 다른 사람에게 보내요. 동맹, 표 사기, 뇌물… 실시간 소식에 누가 누구에게 얼마 보냈는지 떠요. (내 코인 ${me.coins.toLocaleString()})`),
    h('div', { class: 'row pol-row' }, pickPerson('gift'), amt,
      h('button', { type: 'button', class: 'btn sun', disabled: !!S.busy.gf, onclick: () => {
        const t = S.pol.gift; const n = Number(S.pol.amt);
        if (!t) { S.err.gf = '받을 사람을 골라 주세요'; render(); return; }
        if (!(n >= 1)) { S.err.gf = '보낼 코인을 적어 주세요'; render(); return; }
        if (n > me.coins) { S.err.gf = '코인이 모자라요'; render(); return; }
        if (confirm(`${nameOf(t)}님에게 ${n}코인을 보낼까요? 되돌릴 수 없어요.`)) act('gf', async () => { await backend.gift(t, n); S.pol.amt = ''; toast(`<b>${esc(nameOf(t))}</b>님에게 ${n}코인을 보냈어요`); });
      } }, '보내기')),
    S.err.gf ? h('p', { class: 'g-msg bad' }, S.err.gf) : null);
}

/* ================= 대전 ================= */
// 내 방이 시작되면 대전 탭으로 옮기고, 시작 시각에 게임을 자동으로 엶. 제한 시간이 지나면 끝냄
function battleTick() {
  if (!S.data || !S.me) return;
  const now = storeImpl.now();
  const room = backend.myRoom();
  if (room) {
    if (S.battle.last !== room.id) { S.battle.last = room.id; sess.set('rg:lastRoom', room.id); }
    const meP = room.players.find((p) => p.uid === myKey());
    if ((room.phase === 'count' || room.phase === 'play') && meP && !meP.done && S.tab !== 'battle' && !S.battle.playing) setTab('battle');
    if (room.phase === 'play' && meP && !meP.done && !S.battle.opened[room.id] && !S.battle.playing) {
      // 새로고침 등으로 이미 연 적이 있으면 다시 하기 대신 지금 점수로 끝냄
      if (meP.started) { S.battle.opened[room.id] = true; backend.battleEnd(room.id, meP.score).catch(() => {}); }
      else if (now < room.endAt) openBattle(room);
    }
    if (S.battle.handle && S.battle.playing === room.id && room.phase === 'play' && now > room.endAt) S.battle.handle.end();
  }
}
setInterval(battleTick, 250);
// 카운트다운 숫자는 따로 1초마다 (전체를 다시 그리지 않음)
setInterval(() => { for (const el of document.querySelectorAll('[data-count]')) el.textContent = String(Math.max(1, Math.ceil((Number(el.dataset.count) - storeImpl.now()) / 1000))); }, 200);

function openBattle(room) {
  S.battle.opened[room.id] = true;
  if (S.gameHandle) S.gameHandle.close();
  S.playing = true;
  S.battle.playing = room.id;
  backend.battleBegin(room.id).catch(() => {});
  S.battle.handle = openGame(room.game, {
    battle: {
      seed: room.seed,
      onLive: (v) => backend.battleLive(room.id, v).catch(() => {}),
      onEnd: (v) => backend.battleEnd(room.id, v).catch(() => {}),
    },
    // 대전 판도 평소 랭킹에 같이 올라감 (+1코인, 1등 신기록이면 +100)
    onRunEnd: (value) => backend.score(room.game, value).catch(() => {}),
    onClose: () => { S.playing = false; S.battle.playing = ''; S.battle.handle = null; render(); },
  });
}

function battleView() {
  const d = S.data;
  const room = backend.myRoom();
  if (room) return roomView(room);
  const last = S.battle.last && d.rooms.find((r) => r.id === S.battle.last && r.phase === 'done');
  if (last) return [resultCard(last)];
  return lobbyView();
}
function lobbyView() {
  const d = S.data;
  const me = mine();
  const gid = G[S.battle.game] ? S.battle.game : S.pick;
  const g = G[gid];
  const st = S.battle.stake;
  const sel = h('select', { class: 'field', 'aria-label': '게임 고르기', onchange: (e) => { S.battle.game = e.target.value; render(); } },
    ...GAMES.map((x) => h('option', { value: x.id, selected: x.id === gid }, x.name)));
  const poor = me && me.coins < st;
  const make = h('section', { class: 'card2 gen' },
    h('div', { class: 'card2-head' }, h('h3', {}, '대전 방 만들기'), h('span', { class: 'chip-s' }, `최대 ${BATTLE.max}명`)),
    h('p', { class: 'muted' }, '같은 게임, 같은 판으로 동시에 한 판! 판돈은 들어갈 때 내고, 1등이 판돈을 모두 가져가요. 동점이면 나눠요.'),
    h('label', {}, '게임', sel),
    h('p', { class: 'muted small' }, icon(g.icon), ` ${g.desc}`),
    h('div', {}, h('span', { class: 'lbl' }, '판돈'),
      h('div', { class: 'stakes', role: 'radiogroup', 'aria-label': '판돈' }, ...BATTLE.stakes.map((v) =>
        h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === st), class: 'stake' + (v === st ? ' on' : ''), onclick: () => { S.battle.stake = v; render(); } }, v ? `${v}` : '0')))),
    h('button', { class: 'btn sun big', type: 'button', disabled: !!S.busy.mk || poor, onclick: () => act('mk', () => backend.createRoom(gid, st)) },
      poor ? '코인이 모자라요' : S.busy.mk ? '만드는 중…' : st ? `방 만들기 · 판돈 ${st}코인` : '방 만들기 · 판돈 없이'),
    S.err.mk ? h('p', { class: 'g-msg bad' }, S.err.mk) : null);
  const open = d.rooms.filter((r) => r.phase === 'wait');
  const list = h('section', { class: 'card2' },
    h('div', { class: 'card2-head' }, h('h3', {}, '열린 방'), h('span', { class: 'muted' }, `${open.length}개`)),
    S.err.jn ? h('p', { class: 'g-msg bad' }, S.err.jn) : null,
    open.length ? h('ul', { class: 'rooms' }, ...open.map((r) => {
      const host = r.players.find((p) => p.uid === r.host);
      const full = r.players.length >= BATTLE.max;
      const cant = me && me.coins < r.stake;
      return h('li', {},
        icon(G[r.game].icon),
        h('span', { class: 'r-t' }, h('b', {}, G[r.game].name), h('span', { class: 'muted' }, `${host ? host.name : '?'} 방 · ${r.players.length}/${BATTLE.max}명 · ${r.players.map((p) => p.name).join(', ')}`)),
        h('span', { class: 'r-stake' }, r.stake ? `${r.stake}코인` : '무료'),
        h('button', { type: 'button', class: 'btn sun small', disabled: full || cant || !!S.busy.jn, onclick: () => act('jn', () => backend.joinRoom(r.id)) }, full ? '꽉 참' : cant ? '코인 부족' : '입장'));
    })) : h('p', { class: 'muted' }, '열린 방이 없어요. 방을 만들어 친구들을 불러 보세요!'));
  const done = d.rooms.filter((r) => r.phase === 'done' && r.players.length > 1).slice(0, 8);
  const hist = done.length ? h('section', { class: 'card2' },
    h('div', { class: 'card2-head' }, h('h3', {}, '최근 대전')),
    h('ul', { class: 'feed' }, ...done.map((r) => {
      const w = r.players.filter((p) => (r.result.winners || {})[p.uid]).map((p) => p.name);
      return h('li', { class: 'battle' }, h('span', { class: 'ic' }, '승리'),
        h('span', {}, `${w.join(', ')} · ${G[r.game].name} · ${r.players.length}명 · +${r.result.pot}코인`), h('span', { class: 'tm' }, ago(r.result.at || r.at)));
    }))) : null;
  return [make, list, hist];
}

function roomView(room) {
  const g = G[room.game];
  const now = storeImpl.now();
  const isHost = room.host === myKey();
  const meP = room.players.find((p) => p.uid === myKey());
  const head = h('section', { class: 'card2 gen room-head' },
    h('div', { class: 'card2-head' }, h('h3', {}, icon(g.icon), g.name), h('span', { class: 'chip-s' }, room.stake ? `판돈 ${room.stake} · 상금 ${room.pot}코인` : '판돈 없음')),
    h('p', { class: 'muted' }, g.desc));
  if (room.phase === 'wait') {
    head.append(...[
      h('p', { class: 'muted small' }, `${room.players.length}/${BATTLE.max}명 · 시작하면 ${BATTLE.countdown / 1000}초 뒤 모두 같은 판으로 동시에 시작 · 한 판만 · 최대 ${BATTLE.limit / 60000}분`),
      isHost
        ? h('button', { type: 'button', class: 'btn sun big', disabled: room.players.length < 2 || !!S.busy.rs, onclick: () => act('rs', () => backend.startRoom(room.id)) }, room.players.length < 2 ? '한 명 더 들어오면 시작할 수 있어요' : `${room.players.length}명으로 시작하기`)
        : h('p', { class: 'g-msg' }, '방장이 시작하면 바로 게임이 열려요'),
      h('button', { type: 'button', class: 'btn', disabled: !!S.busy.lv, onclick: () => act('lv', () => backend.leaveRoom(room.id)) }, room.stake ? `나가기 (판돈 ${room.stake}코인 돌려받기)` : '나가기'),
      S.err.rs ? h('p', { class: 'g-msg bad' }, S.err.rs) : null,
      S.err.lv ? h('p', { class: 'g-msg bad' }, S.err.lv) : null].filter(Boolean));
    return [head, crowdCard(room), chatCard(room)];
  }
  if (room.phase === 'count') {
    head.append(h('div', { class: 'countdown' }, h('b', { 'data-count': room.startAt }, String(Math.max(1, Math.ceil((room.startAt - now) / 1000)))), h('span', {}, '곧 시작해요! 준비하세요')));
    return [head, crowdCard(room)];
  }
  // 진행 중: 실시간 점수
  const rows = room.players.slice().sort((a, b) => b.score - a.score || a.at - b.at);
  head.append(...[
    h('p', { class: 'vt-left' }, '남은 시간 ', h('b', { 'data-left': room.endAt }, left(room.endAt - now)), ` · 끝난 사람 ${room.players.filter((p) => p.done).length}/${room.players.length}`),
    h('ol', { class: 'board' }, ...rows.map((p, i) => rankRow(i, p.name, g.fmt(p.score), p.done ? '끝' : '하는 중…', p.uid === myKey()))),
    meP && !meP.done && !meP.started && !S.battle.playing ? h('button', { type: 'button', class: 'btn sun big', onclick: () => openBattle(room) }, '지금 시작') : null,
    meP && meP.done ? h('p', { class: 'g-msg' }, '내 판은 끝났어요. 모두 끝나거나 시간이 다 되면 결과가 나와요') : null].filter(Boolean));
  return [head];
}

// 참가자 줄: 이빨 얼굴 위에 방금 한 말이 말풍선으로 떠요
function crowdCard(room) {
  const now = storeImpl.now();
  const lastSaid = {};
  for (const m of room.chat) lastSaid[m.uid] = m;
  return h('section', { class: 'card2 stage' },
    h('ul', { class: 'seats' }, ...room.players.map((p) => {
      const m = lastSaid[p.uid];
      const age = m ? (now - m.t) / 1000 : 99;
      return h('li', { class: p.uid === myKey() ? 'me' : '' },
        m && age < 8 ? h('span', { class: 'say', style: `animation-delay:-${age.toFixed(2)}s` }, m.text) : null,
        toothSvg(),
        h('b', {}, p.name, p.uid === room.host ? h('em', {}, '방장') : null));
    })));
}

// 대기실 채팅: 칸과 목록은 방마다 한 번만 만들고 새 말만 붙임 (입력 중 포커스 유지)
function chatCard(room) {
  let c = cache.chat;
  if (!c || c.id !== room.id) {
    const input = h('input', { class: 'field', maxlength: CHAT_MAX, enterkeyhint: 'send', autocomplete: 'off', placeholder: '대화하기' });
    const log = h('ul', { class: 'chatlog', 'aria-live': 'polite' });
    const send = async () => {
      const t = input.value.trim();
      if (!t || c.sending) return;
      c.sending = true;
      try { await backend.chat(room.id, t); input.value = ''; } catch (ex) { toast(esc(errText(ex))); }
      c.sending = false;
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send(); } });
    const form = h('form', { class: 'chat-in', onsubmit: (e) => { e.preventDefault(); send(); input.focus(); } }, input, h('button', { type: 'submit', class: 'btn sun' }, '보내기'));
    c = cache.chat = { id: room.id, log, input, msgs: {}, el: h('section', { class: 'card2 chat' }, h('div', { class: 'card2-head' }, h('h3', {}, '대기실 수다')), log, form) };
  }
  const nearBottom = c.log.scrollHeight - c.log.scrollTop - c.log.clientHeight < 40;
  const items = room.chat.slice(-80).map((m) => {
    if (!c.msgs[m.id]) {
      const mineM = m.uid === myKey();
      c.msgs[m.id] = h('li', { class: mineM ? 'mine' : '' }, mineM ? null : h('span', { class: 'who' }, m.who), h('span', { class: 'msg' }, m.text));
    }
    return c.msgs[m.id];
  });
  setKids(c.log, items.length ? items : [c.empty || (c.empty = h('li', { class: 'none' }, '아직 조용해요. 먼저 말을 걸어 보세요'))]);
  if (nearBottom || !c.scrolled) { c.log.scrollTop = c.log.scrollHeight; c.scrolled = true; }
  return c.el;
}

function resultCard(room) {
  const g = G[room.game];
  const r = room.result;
  const scores = r.scores || {};
  const rows = room.players.slice().sort((a, b) => (scores[b.uid] || 0) - (scores[a.uid] || 0) || a.at - b.at);
  const won = Number((r.winners || {})[myKey()]) || 0;
  const net = won - room.stake;
  return h('section', { class: 'card2 gen result' },
    h('div', { class: 'card2-head' }, h('h3', {}, icon(g.icon), `${g.name} 대전 결과`), h('span', { class: 'chip-s' }, `상금 ${r.pot}코인`)),
    h('p', { class: 'big-res ' + (net > 0 ? 'win' : net < 0 ? 'lose' : '') }, won ? (net > 0 ? `승리! +${net}코인` : `무승부 · 판돈 돌려받음`) : room.stake ? `아쉬워요 · -${room.stake}코인` : '아쉬워요'),
    h('ol', { class: 'board' }, ...rows.map((p, i) => rankRow(i, p.name, g.fmt(scores[p.uid] || 0), (r.winners || {})[p.uid] ? `+${r.winners[p.uid]}코인` : '', p.uid === myKey()))),
    h('button', { type: 'button', class: 'btn sun big', onclick: () => { S.battle.last = ''; sess.set('rg:lastRoom', ''); render(); } }, '확인'));
}

function gachaView() {
  const d = S.data;
  const me = mine();
  const r = d.rules;
  const last = S.gacha.last;
  const slot = h('div', { id: 'slot', class: 'slot' + (last === 'win' ? ' win' : last === 'lose' ? ' lose' : '') + (S.gacha.busy ? ' spin' : '') },
    S.gacha.busy ? '?' : last === 'win' ? `+${r.jackpot}` : last === 'lose' ? '꽝' : 'C');
  const err = last && last.startsWith('err:') ? last.slice(4) : '';
  const jackpots = d.feed.filter((x) => x.kind === 'jackpot');
  const poor = !me || me.coins < r.bet;
  return h('section', { class: 'card2 gacha' },
    h('h3', {}, '코인 뽑기'),
    h('p', { class: 'muted' }, `${r.bet}코인을 걸면 ${100 / r.odds}% 확률로 ${r.jackpot}코인, 나머지는 꽝`),
    slot,
    h('p', { class: 'stats' }, me ? `내 코인 ${me.coins.toLocaleString()} · 뽑기 ${me.bets}번` : ''),
    h('button', { class: 'btn sun big', type: 'button', disabled: S.gacha.busy || poor, onclick: gacha }, me && poor ? '코인이 모자라요' : `${r.bet}코인 걸기`),
    err ? h('p', { class: 'g-msg bad' }, err) : null,
    jackpots.length ? h('p', { class: 'stats' }, `최근 당첨: ${jackpots.slice(0, 5).map((x) => `${x.who} (${ago(x.t)})`).join(', ')}`) : null);
}

function adminCard() {
  if (cache.admin) return cache.admin;
  const who = h('input', { class: 'field', placeholder: '닉네임' });
  const amt = h('input', { class: 'field', inputmode: 'numeric', placeholder: '코인 (+/-)' });
  const out = h('p', { class: 'g-msg' });
  const run = async (op, extra = {}, ask) => {
    if (ask && !confirm(ask)) return;
    try { await backend.admin(op, extra); out.textContent = '완료'; } catch (ex) { out.textContent = errText(ex); }
  };
  return (cache.admin = h('section', { class: 'card2 admin' },
    h('h3', {}, '관리자'), h('p', { class: 'muted' }, backend.adminHelp), h('p', { class: 'muted' }, `내 uid: ${backend.myUid() || '(먼저 입장)'}`),
    h('div', { class: 'row' }, who, amt),
    h('div', { class: 'row' },
      h('button', { class: 'btn', type: 'button', onclick: () => run('coins', { target: who.value, amount: amt.value }) }, '코인 주기/빼기'),
      h('button', { class: 'btn danger', type: 'button', onclick: () => run('kick', { target: who.value }, `${who.value} 님과 기록을 지울까요?`) }, '참가자 지우기')),
    h('div', { class: 'row' },
      h('button', { class: 'btn danger', type: 'button', onclick: () => run('reset', {}, '모든 기록·코인·투표·대전 방을 0으로 돌릴까요? (참가자는 남음)') }, '시즌 초기화'),
      h('button', { class: 'btn danger', type: 'button', onclick: () => run('wipe', {}, '참가자·대전 방까지 전부 지울까요?') }, '전부 지우기')),
    out));
}
addEventListener('hashchange', () => { cache.admin = null; render(); });

// 남은 시간 표시는 1초마다
// 새 버전이 배포되면 자동 새로고침 (게임 중·입력 중이면 미룸). 배포 때 __BUILD__ 가 커밋 번호로 바뀜
const BUILD = '__BUILD__';
async function checkUpdate() {
  if (BUILD.startsWith('__')) return;
  try {
    const v = (await (await fetch(`version.txt?t=${Date.now()}`, { cache: 'no-store' })).text()).trim();
    if (v && v !== BUILD && !document.querySelector('.game') && !typing() && !document.activeElement?.matches?.('input, textarea, select')) location.reload();
  } catch { /* 오프라인 */ }
}
setInterval(checkUpdate, 60e3);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(); });
checkUpdate();
setInterval(() => { for (const el of document.querySelectorAll('[data-left]')) el.textContent = left(Number(el.dataset.left) - storeImpl.now()); }, 1000);
setInterval(() => { if (S.data && !S.playing) render(); }, 30000);
render();
