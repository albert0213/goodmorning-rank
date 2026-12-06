// 연아샘 랭킹 — 랭킹 게임 + 코인 + 투표 + 커뮤니티
import { openGame } from './games.js';
import { GAME_ICONS } from './icons.js';
import { FIREBASE_CONFIG } from './config.js';
import { createBackend, cleanName, NAME_MAX, TEXT_MAX } from './backend.js';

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
const TABS = [['dash', '홈'], ['games', '게임'], ['vote', '투표'], ['board', '커뮤니티'], ['gacha', '뽑기']];
const S = {
  data: null,
  me: null, // { name, key }
  tab: TABS.some(([t]) => t === sess.get('rg:tab')) ? sess.get('rg:tab') : 'dash',
  pick: G[sess.get('rg:pick')] ? sess.get('rg:pick') : GAMES[0].id,
  msg: {},
  online: true,
  seenFeed: null,
  seenPosts: null,
  gacha: { busy: false, last: null },
  joinMsg: '',
  playing: false,
  drafts: {},
  open: {}, // 댓글 펼친 글
  busy: {},
  err: {},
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
  empty: '내용을 적어 주세요', gone: '지워진 글이에요', not_mine: '내 글만 지울 수 있어요',
};
const errText = (ex) => ERR[ex && ex.code] || '잠시 뒤 다시 해 주세요';

function take(state) {
  if (!state) return;
  const prevFeed = S.seenFeed;
  const prevPosts = S.seenPosts;
  S.data = state;
  S.me = backend.me();
  // 남이 만든 새 소식은 토스트로
  const topFeed = state.feed[0] ? state.feed[0].t : 0;
  if (prevFeed != null) {
    for (const ev of state.feed.filter((x) => x.t > prevFeed).reverse()) {
      if (S.me && ev.who === S.me.name) continue;
      if (['record', 'jackpot', 'join', 'penalty'].includes(ev.kind)) toast(feedText(ev));
    }
  }
  S.seenFeed = Math.max(prevFeed || 0, topFeed);
  const topPost = state.posts[0] ? state.posts[0].t : 0;
  if (prevPosts != null) {
    for (const p of state.posts.filter((x) => x.t > prevPosts && x.uid !== myKey()).reverse()) toast(`<b>${esc(p.who)}</b>님 새 글 · ${esc(p.text.slice(0, 24))}${p.text.length > 24 ? '…' : ''}`);
  }
  S.seenPosts = Math.max(prevPosts || 0, topPost);
  render();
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
async function logout() { await backend.logout(); S.me = null; render(); }

/* ================= 게임 ================= */
function play(id) {
  const g = G[id];
  if (!g || !S.me) return;
  S.playing = true;
  openGame(id, {
    onRunEnd: async (value) => {
      let text = '';
      try {
        const r = await backend.score(id, value);
        text = runText(g, r);
        if (r.record) toast(`<b>1등 신기록!</b> ${esc(g.name)} ${esc(g.fmt(r.value))} · +${r.earned}코인`);
      } catch (ex) {
        if (ex.code === 'net' || ex.code === 'server') { const q = readPend(); q.push({ game: id, value, at: Date.now() }); writePend(q); text = `${g.fmt(value)} · 연결되면 자동으로 올려요`; }
        else text = errText(ex);
      }
      S.msg[id] = text;
    },
    onClose: () => { S.playing = false; render(); },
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
const roundLabel = (r) => `${Number(r.slice(5, 7))}/${Number(r.slice(8, 10))} 정오`;
function feedText(ev) {
  const g = G[ev.game];
  if (ev.kind === 'join') return `<b>${esc(ev.who)}</b>님이 들어왔어요`;
  if (ev.kind === 'jackpot') return `<b>${esc(ev.who)}</b>님 코인 뽑기 1% 당첨 · +${ev.coins}코인`;
  if (ev.kind === 'penalty') return `<b>${esc(ev.who)}</b>님 정오 투표 최다득표 (${ev.votes}표) · -${ev.coins}코인`;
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
function rankRow(i, who, pts, sub, isMe, cls = '') {
  return h('li', { class: (i < 3 ? `top top${i + 1}` : '') + (isMe ? ' me' : '') + (cls ? ` ${cls}` : '') },
    h('span', { class: 'rank' }, String(i + 1)),
    h('span', { class: 'who' }, h('span', { class: 'nm' }, who), sub ? h('span', { class: 'sub2' }, sub) : null),
    h('span', { class: 'pts' }, pts));
}
// 입력 중이면 다시 그리기를 미뤘다가 손을 떼면 그림
let dirty = false;
const typing = () => { const a = document.activeElement; return a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && $('#main').contains(a) && !a.closest('.join, .admin'); };
document.addEventListener('focusout', () => setTimeout(() => { if (dirty && !typing()) render(); }, 0));
function render() {
  renderStatus();
  if (typing()) { dirty = true; return; }
  dirty = false;
  const main = $('#main');
  const d = S.data;
  const kids = [];
  if (d && d.storage === 'mock') kids.push(h('p', { class: 'warnbar' }, '테스트 모드(?mock): 이 브라우저 안에서만 저장돼요'));
  if (!S.me) kids.push(joinCard());
  if (S.me) kids.push(tabsBar());
  if (!d) { kids.push(h('p', { class: 'muted' }, S.online ? '불러오는 중…' : '서버에 연결할 수 없어요. 잠시 뒤 다시 시도해요.')); setKids(main, kids); return; }
  const tab = S.me ? S.tab : 'dash';
  if (tab === 'dash') kids.push(...dashView());
  if (tab === 'games') kids.push(...gamesView());
  if (tab === 'vote') kids.push(...voteView());
  if (tab === 'board') kids.push(...boardView());
  if (tab === 'gacha') kids.push(gachaView());
  if (location.hash === '#admin') kids.push(adminCard());
  setKids(main, kids);
}
// 같은 노드는 제자리에 두고(입력 중인 칸 포커스 유지) 나머지만 갈아끼움
function setKids(box, kids) {
  for (const el of [...box.children]) if (!kids.includes(el)) el.remove();
  kids.forEach((k, i) => { if (box.children[i] !== k) box.insertBefore(k, box.children[i] || null); });
}
function setTab(id) { S.tab = id; sess.set('rg:tab', id); if (id === 'board' && S.data) store.set('rg:boardSeen', String(S.data.posts[0] ? S.data.posts[0].t : 0)); render(); }
function tabsBar() {
  const d = S.data;
  const seen = Number(store.get('rg:boardSeen')) || 0;
  const newPosts = d ? d.posts.filter((p) => p.t > seen && p.uid !== myKey()).length : 0;
  if (S.tab === 'board' && d && d.posts[0] && d.posts[0].t > seen) store.set('rg:boardSeen', String(d.posts[0].t));
  const noVote = d && S.me && !d.vote.mine;
  const badge = { board: S.tab !== 'board' && newPosts ? String(newPosts) : '', vote: noVote ? '!' : '' };
  return h('div', { class: 'tabs', role: 'tablist', 'aria-label': '화면 고르기' }, ...TABS.map(([id, name]) =>
    h('button', { type: 'button', role: 'tab', 'aria-selected': String(S.tab === id), onclick: () => setTab(id) }, name, badge[id] ? h('span', { class: 'tab-new' }, badge[id]) : null)));
}
// 입력칸: 쓰던 내용은 drafts에 남겨 둠
function draftInput(tag, key, props) {
  const el = h(tag, { ...props });
  el.value = S.drafts[key] || '';
  el.addEventListener('input', () => { S.drafts[key] = el.value; const c = el.parentElement && el.parentElement.querySelector('.count'); if (c) c.textContent = `${el.value.length}/${TEXT_MAX}`; });
  return el;
}

const cache = {};
function joinCard() {
  if (cache.join) { cache.joinMsg.textContent = S.joinMsg; return cache.join; }
  // 한글 입력 중(조합 중)에 maxlength로 자르면 폰 키보드에서 마지막 글자가 깨져서, 조합이 끝난 뒤에 자름
  const name = h('input', { class: 'field', id: 'j-name', autocomplete: 'off', autocapitalize: 'off', enterkeyhint: 'next', placeholder: `최대 ${NAME_MAX}글자` });
  const clip = () => { const v = cleanName(name.value); if (v !== name.value) name.value = v; };
  name.addEventListener('input', (e) => { if (!e.isComposing) clip(); });
  name.addEventListener('compositionend', () => setTimeout(clip, 0));
  name.addEventListener('blur', clip);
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
        h('button', { class: 'linkbtn', type: 'button', onclick: () => { if (confirm('이 기기에서 로그아웃할까요?')) logout(); } }, '로그아웃'))));
  }
  const r = d.rules;
  out.push(h('section', { class: 'card2' },
    h('div', { class: 'card2-head' }, h('h3', {}, '코인 순위'),
      h('div', { class: 'rules' }, h('span', { class: 'chip-s' }, `한 판 +${r.play}`), h('span', { class: 'chip-s' }, `1등 신기록 +${r.record}`), h('span', { class: 'chip-s' }, `뽑기 ${100 / r.odds}% ${r.jackpot}`), h('span', { class: 'chip-s red' }, `정오 투표 -${r.penalty}`))),
    d.players.length
      ? h('ol', { class: 'board coins' }, ...d.players.map((p, i) => rankRow(i, p.name, `${p.coins.toLocaleString()}코인`,
        `1등 ${p.firsts}개 · ${p.plays}판 · 뽑기 ${p.bets}번${p.penalties ? ` · 벌점 ${p.penalties}회` : ''}`, p.key === myKey(), p.coins < 0 ? 'neg' : '')))
      : h('p', { class: 'muted' }, '아직 아무도 없어요. 첫 번째로 입장해 보세요!')));
  if (S.me) out.push(voteMini());
  out.push(h('section', { class: 'card2' },
    h('div', { class: 'card2-head' }, h('h3', {}, '게임별 순위'), h('span', { class: 'muted' }, '누르면 바로 그 게임으로')),
    h('div', { class: 'gboards' }, ...GAMES.map((g) => {
      const list = d.best[g.id] || [];
      return h('button', { type: 'button', class: 'gcard', onclick: () => { if (!S.me) return; S.pick = g.id; sess.set('rg:pick', g.id); setTab('games'); scrollTo({ top: 0, behavior: 'smooth' }); } },
        h('h4', {}, icon(g.icon), g.name),
        list.length ? h('ol', { class: 'board' }, ...list.map((x, i) => rankRow(i, x.who, g.fmt(x.best), null, x.key === myKey()))) : h('p', { class: 'empty' }, '아직 기록 없음'));
    }))));
  out.push(feedCard());
  return out;
}
function voteMini() {
  const v = S.data.vote;
  const top = Object.entries(v.tally).sort((a, b) => b[1] - a[1])[0];
  return h('button', { type: 'button', class: 'card2 votemini', onclick: () => setTab('vote') },
    h('span', { class: 'vm-t' }, '오늘의 투표'),
    h('span', { class: 'vm-s' }, top ? `지금 1위 ${nameOf(top[0])} ${top[1]}표 · ` : '아직 표 없음 · ', h('span', { 'data-left': v.closesAt }, left(v.closesAt - storeImpl.now()))),
    h('span', { class: 'vm-go' }, v.mine ? `내 표: ${nameOf(v.mine)}` : '투표하러 가기'));
}
function feedCard() {
  const d = S.data;
  const label = { join: '입장', record: '1등', best: '신기록', jackpot: '당첨', penalty: '벌점' };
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
    list.length ? h('ol', { class: 'board' }, ...list.map((x, i) => rankRow(i, x.who, g.fmt(x.best), ago(x.at), x.key === myKey()))) : null);
  return [tiles, card];
}

/* ================= 투표 ================= */
function voteView() {
  const d = S.data;
  const v = d.vote;
  const rows = d.players.map((p) => ({ p, n: v.tally[p.key] || 0 })).sort((a, b) => b.n - a.n || a.p.name.localeCompare(b.p.name));
  const max = Math.max(1, ...rows.map((x) => x.n));
  const card = h('section', { class: 'card2 vote' },
    h('div', { class: 'card2-head' }, h('h3', {}, '오늘의 투표'), h('span', { class: 'chip-s red' }, `최다득표 -${d.rules.penalty}코인`)),
    h('p', { class: 'muted' }, `매일 정오(12시)에 마감돼요. 가장 많이 뽑힌 사람은 코인 ${d.rules.penalty}개를 잃어요. 동점이면 모두 잃어요. 마감 전에는 표를 바꿀 수 있어요.`),
    h('p', { class: 'vt-left' }, `${roundLabel(v.round)} 마감 · `, h('b', { 'data-left': v.closesAt }, left(v.closesAt - storeImpl.now())), ` · ${v.voters}명 투표`),
    S.err.vote ? h('p', { class: 'g-msg bad' }, S.err.vote) : null,
    h('ol', { class: 'vlist' }, ...rows.map(({ p, n }) => {
      const self = p.key === myKey();
      const picked = v.mine === p.key;
      return h('li', { class: (picked ? 'picked' : '') + (self ? ' self' : '') },
        h('span', { class: 'vn' }, p.name, self ? h('em', {}, '나') : null),
        h('span', { class: 'vbar' }, h('i', { style: `width:${(n / max) * 100}%` })),
        h('span', { class: 'vc' }, `${n}표`),
        self ? h('span', { class: 'vbtn' }) : h('button', { type: 'button', class: 'btn small vbtn' + (picked ? ' sun' : ''), disabled: !!S.busy.vote, onclick: () => act('vote', () => backend.vote(picked ? '' : p.key)) }, picked ? '내 선택' : '뽑기'));
    })));
  const hist = h('section', { class: 'card2' },
    h('div', { class: 'card2-head' }, h('h3', {}, '지난 결과')),
    d.penalties.length ? h('ul', { class: 'feed' }, ...d.penalties.slice(0, 14).map((x) => h('li', { class: x.targets.length ? 'penalty' : '' },
      h('span', { class: 'ic' }, roundLabel(x.round)),
      h('span', {}, x.targets.length ? `${x.targets.map((t) => t.name).join(', ')} · ${x.targets[0].votes}표 · -${d.rules.penalty}코인` : '표 없음'),
      h('span', { class: 'tm' }, `${x.total}표`)))) : h('p', { class: 'muted' }, '아직 마감된 투표가 없어요'));
  return [card, hist];
}

/* ================= 커뮤니티 ================= */
function boardView() {
  const d = S.data;
  const ta = draftInput('textarea', 'post', { class: 'field ta', maxlength: TEXT_MAX, rows: 3, placeholder: '아무 얘기나 남겨 보세요' });
  const compose = h('section', { class: 'card2 compose' },
    h('div', { class: 'card2-head' }, h('h3', {}, '커뮤니티'), h('span', { class: 'muted' }, `${d.posts.length}개의 글`)),
    ta,
    h('div', { class: 'row end' },
      h('span', { class: 'count muted' }, `${(S.drafts.post || '').length}/${TEXT_MAX}`),
      h('button', { type: 'button', class: 'btn sun', disabled: !!S.busy.post, onclick: () => act('post', async () => { await backend.post(S.drafts.post); S.drafts.post = ''; }) }, S.busy.post ? '올리는 중…' : '올리기')),
    S.err.post ? h('p', { class: 'g-msg bad' }, S.err.post) : null);
  const posts = d.posts.map((p) => postCard(p));
  return [compose, ...(posts.length ? posts : [h('p', { class: 'muted center' }, '첫 글을 남겨 보세요')])];
}
function postCard(p) {
  const mineP = p.uid === myKey();
  const liked = p.likes.includes(myKey());
  const open = S.open[p.id] || p.comments.length <= 2;
  const ck = `c:${p.id}`;
  const input = draftInput('input', ck, { class: 'field sm', maxlength: TEXT_MAX, placeholder: '댓글 달기' });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); sendComment(p.id); } });
  const shown = open ? p.comments : p.comments.slice(-2);
  return h('article', { class: 'card2 post' },
    h('header', { class: 'p-head' }, h('span', { class: 'p-av' }, toothSvg()), h('b', {}, p.who), h('span', { class: 'tm' }, ago(p.t)),
      mineP ? h('button', { type: 'button', class: 'linkbtn p-del', onclick: () => { if (confirm('이 글을 지울까요?')) act(`d:${p.id}`, () => backend.deletePost(p.id)); } }, '삭제') : null),
    h('p', { class: 'p-text' }, p.text),
    h('div', { class: 'p-acts' },
      h('button', { type: 'button', class: 'pill' + (liked ? ' on' : ''), 'aria-pressed': String(liked), onclick: () => act(`l:${p.id}`, () => backend.like(p.id)) }, `♥ ${p.likes.length}`),
      h('span', { class: 'muted' }, `댓글 ${p.comments.length}`),
      !open ? h('button', { type: 'button', class: 'linkbtn', onclick: () => { S.open[p.id] = true; render(); } }, `이전 댓글 ${p.comments.length - 2}개 보기`) : null),
    shown.length ? h('ul', { class: 'cmts' }, ...shown.map((c) => h('li', {},
      h('b', {}, c.who), h('span', { class: 'c-text' }, c.text), h('span', { class: 'tm' }, ago(c.t)),
      c.uid === myKey() ? h('button', { type: 'button', class: 'x', 'aria-label': '댓글 지우기', onclick: () => act(`dc:${c.id}`, () => backend.deleteComment(p.id, c.id)) }, '×') : null))) : null,
    h('div', { class: 'c-new' }, input, h('button', { type: 'button', class: 'btn small', disabled: !!S.busy[ck], onclick: () => sendComment(p.id) }, '등록')),
    S.err[ck] ? h('p', { class: 'g-msg bad' }, S.err[ck]) : null);
}
function sendComment(id) {
  const ck = `c:${id}`;
  act(ck, async () => { await backend.comment(id, S.drafts[ck]); S.drafts[ck] = ''; S.open[id] = true; });
  document.activeElement && document.activeElement.blur && document.activeElement.blur();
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
      h('button', { class: 'btn danger', type: 'button', onclick: () => run('reset', {}, '모든 기록·코인·투표를 0으로 돌릴까요? (참가자·글은 남음)') }, '시즌 초기화'),
      h('button', { class: 'btn danger', type: 'button', onclick: () => run('wipe', {}, '참가자·글까지 전부 지울까요?') }, '전부 지우기')),
    out));
}
addEventListener('hashchange', () => { cache.admin = null; render(); });

// 남은 시간 표시는 1초마다
setInterval(() => { for (const el of document.querySelectorAll('[data-left]')) el.textContent = left(Number(el.dataset.left) - storeImpl.now()); }, 1000);
setInterval(() => { if (S.data && !S.playing) render(); }, 30000);
render();
