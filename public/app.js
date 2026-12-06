// 굿모닝 랭킹 — 랭킹 게임만 모아 둔 화면. 코인: 한 판 +1 · 1등 신기록 +100 · 1코인 걸기(1% 99코인)
import { openGame } from './games.js';
import { GAME_ICONS } from './icons.js';
import { FIREBASE_CONFIG } from './config.js';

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
  del(k) { try { localStorage.removeItem(k); } catch { /* 무시 */ } },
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
  ['stroop', '굿모닝 색깔 맞히기', 'stroop', '개', '글자 말고 글자 색 고르기 · 갈수록 시간이 짧아져요'],
  ['alarm', '알람 끄기', 'alarm', '개', '울리는 알람을 탭해서 끄기 · 3번 놓치면 끝'],
  ['magpie', '까치 날리기', 'magpie', '개', '탭해서 날아 건물 사이 틈 지나기 · 지날수록 빨라져요'],
  ['morning', '굿모닝 게임', 'morning', '개', '드래그로 묶어 숫자 합 10 만들기 · 2분 동안 지운 얼굴 수'],
  ['stairs', '관악 계단 오르기', 'stairs', '계단', '다음 계단 방향을 골라 오르기 · 시간 막대가 갈수록 빨리 줄어요'],
  ['busrank', '버스 피하기', 'bus', sec, '좌우로 차선 바꿔 버스 피하기 · 부딪힐 때까지 버틴 시간 (0.1초 단위)'],
  ['tower', '301동 쌓기', 'tower', '층', '탭해서 층 내려놓기 · 무너질 때까지 높이'],
  ['zodiac', '별 잇기', 'star', '개', '반짝인 순서대로 별 탭 · 최대 12단계'],
  ['shuttle', '셔틀 타이밍', 'shuttle', '번', '정류장 칸에 들어왔을 때 탭해서 세우기 · 갈수록 빨라져요'],
  ['coffee', '아아 따르기', 'coffee', '잔', '꾹 눌러 따르고 노란 칸에서 손 떼기 · 넘치면 끝'],
  ['numbers', '번호표 순서대로', 'numbers', '단계', '흩어진 번호를 1부터 순서대로 탭 · 단계마다 하나씩 늘어요'],
  ['lift', '리프팅', 'lift', '번', '떨어지는 공을 탭해서 띄우기 · 바닥에 닿으면 끝'],
  ['snake', '김밥 꼬리잡기', 'snake', '개', '김밥 먹고 길어지기 · 벽이나 꼬리에 닿으면 끝'],
  ['bridge', '잔디밭 다리 놓기', 'bridge', '칸', '꾹 눌러 막대 늘이고 떼서 다리 놓기 · 모자라거나 넘치면 끝'],
].map(([id, name, icon, unit, desc]) => ({ id, name, icon, desc, fmt: typeof unit === 'function' ? unit : (n) => `${n}${unit}` }));
const G = Object.fromEntries(GAMES.map((g) => [g.id, g]));
const icon = (id, cls = 'g-ico') => { const el = h('span', { class: cls, 'aria-hidden': 'true' }); el.innerHTML = GAME_ICONS[id] || ''; return el; };

const FACE = `<g class="head"><circle class="skin" cx="50" cy="50" r="44" fill="#FCEA2B" stroke="#111" stroke-width="4.6"/><g class="feat"><path d="M25.5 46 Q33.7 32 41.9 46 M58.1 46 Q66.3 32 74.5 46" fill="none" stroke="#111" stroke-width="4.4" stroke-linecap="round"/><path d="M22 61 Q50 57 78 61 Q79 66 76 71 Q68 84 50 84.5 Q32 84 24 71 Q21 66 22 61 Z" fill="#EA5A47" stroke="#111" stroke-width="4.4" stroke-linejoin="round"/><path d="M24.6 63.3 Q50 60 75.4 63.3 Q75.2 67.4 73.8 70.6 Q50 73.6 26.2 70.6 Q24.8 67.4 24.6 63.3 Z" fill="#fff"/><path d="M26.2 70.8 Q50 74 73.8 70.8" fill="none" stroke="#111" stroke-width="3.6" stroke-linecap="round"/></g></g>`;
const faceSvg = () => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 100 100'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = FACE; return s; };
$('#logo').innerHTML = FACE;
$('#logo').addEventListener('click', (e) => { const l = e.currentTarget; l.classList.remove('boing'); void l.getBoundingClientRect(); l.classList.add('boing'); });

/* ================= 상태 ================= */
const TABS = [['dash', '대시보드'], ['games', '랭킹 게임'], ['gacha', '코인 뽑기']];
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
};
const myKey = () => (S.me ? S.me.key : '');
const mine = () => (S.data && S.me ? S.data.players.find((p) => p.key === myKey()) : null);

/* ================= 백엔드 (Firebase 설정이 있으면 Firebase, 없으면 로컬 서버) ================= */
const backend = FIREBASE_CONFIG ? (await import('./backend-firebase.js')).createBackend(FIREBASE_CONFIG) : (await import('./backend-http.js')).createBackend();
const ERR = {
  no_name: '닉네임을 적어 주세요', bad_pin: 'PIN은 숫자 4자리예요', wrong_pin: 'PIN이 달라요 (처음 정한 PIN으로)',
  full: '방이 꽉 찼어요', no_player: '등록 정보가 없어요. 다시 입장해 주세요', no_coin: '코인이 모자라요',
  bad_value: '기록이 이상해요', bad_game: '없는 게임이에요', not_admin: '관리자가 아니에요', net: '인터넷 연결을 확인해 주세요',
  too_many: '시도가 너무 많아요. 잠시 뒤 다시 해 주세요', auth_off: 'Firebase에서 이메일/비밀번호 로그인을 켜 주세요',
  taken: '방금 다른 사람이 쓴 닉네임이에요', no_target: '그런 닉네임이 없어요',
};
function take(state) {
  if (!state) return;
  const prevFeed = S.seenFeed;
  S.data = state;
  S.me = backend.me();
  // 남이 세운 새 소식은 토스트로
  const top = state.feed[0] ? state.feed[0].t : 0;
  if (prevFeed != null) {
    for (const ev of state.feed.filter((x) => x.t > prevFeed).reverse()) {
      if (S.me && ev.who === S.me.name) continue;
      if (ev.kind === 'record' || ev.kind === 'jackpot' || ev.kind === 'join') toast(feedText(ev));
    }
  }
  S.seenFeed = Math.max(prevFeed || 0, top);
  if (!S.playing) render();
  else renderStatus();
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
  } catch (ex) { S.joinMsg = ERR[ex.code] || '잠시 뒤 다시 해 주세요'; render(); }
}
async function logout() { await backend.logout(); S.me = null; render(); }

/* ================= 게임 ================= */
function play(id) {
  const g = G[id];
  if (!g || !S.me) return;
  S.playing = true;
  backend.setSlow(true);
  openGame(id, {
    onRunEnd: async (value) => {
      let text = '';
      try {
        const r = await backend.score(id, value);
        text = runText(g, r);
        if (r.record) toast(`<b>1등 신기록!</b> ${esc(g.name)} ${esc(g.fmt(r.value))} · +${r.earned}코인`);
      } catch (ex) {
        if (ex.code === 'net' || ex.code === 'server') { const q = readPend(); q.push({ game: id, value, at: Date.now() }); writePend(q); text = `${g.fmt(value)} · 연결되면 자동으로 올려요`; }
        else text = ERR[ex.code] || '기록을 못 올렸어요';
      }
      S.msg[id] = text;
    },
    onClose: () => { S.playing = false; backend.setSlow(false); render(); },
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
    S.gacha.last = 'err:' + (ERR[ex.code] || '잠시 뒤 다시 해 주세요');
  }
  S.gacha.busy = false;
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
  const s = Math.max(0, Math.round(((S.data ? S.data.now : Date.now()) - t) / 1000));
  if (s < 60) return '방금';
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  return `${Math.floor(s / 86400)}일 전`;
}
function feedText(ev) {
  const g = G[ev.game];
  if (ev.kind === 'join') return `<b>${esc(ev.who)}</b>님이 들어왔어요`;
  if (ev.kind === 'jackpot') return `<b>${esc(ev.who)}</b>님 코인 뽑기 1% 당첨 · +${ev.coins}코인`;
  if (ev.kind === 'record') return `<b>${esc(ev.who)}</b>님 ${esc(g ? g.name : '')} 1등 신기록 ${esc(g ? g.fmt(ev.value) : ev.value)}${ev.beat ? ` · ${esc(ev.beat)}님 제침` : ''} · +${ev.coins}코인`;
  return `<b>${esc(ev.who)}</b>님 ${esc(g ? g.name : '')} 내 신기록 ${esc(g ? g.fmt(ev.value) : ev.value)} · ${ev.rank}등`;
}
function renderStatus() {
  const d = S.data;
  const st = $('#status');
  st.replaceChildren(
    d ? `참가자 ${d.players.length}명 · ` : '',
    h('span', { class: 'live' + (S.online ? '' : ' off') }, h('i'), S.online ? '실시간' : '연결 끊김'),
  );
  const crowd = $('#crowd');
  crowd.replaceChildren(...(d ? d.players : []).slice().sort((a, b) => a.at - b.at).map((p) => {
    const li = h('li', { class: p.key === myKey() ? 'me' : '' });
    li.append(faceSvg(), p.name);
    return li;
  }));
}
function rankRow(i, who, pts, sub, isMe) {
  return h('li', { class: (i < 3 ? `top top${i + 1}` : '') + (isMe ? ' me' : '') },
    h('span', { class: 'rank' }, String(i + 1)),
    h('span', { class: 'who' }, h('span', { class: 'nm' }, who), sub ? h('span', { class: 'sub2' }, sub) : null),
    h('span', { class: 'pts' }, pts));
}
function render() {
  renderStatus();
  const main = $('#main');
  const d = S.data;
  const kids = [];
  if (d && d.storage === 'memory') kids.push(h('p', { class: 'warnbar' }, '저장소(Redis)가 아직 연결되지 않았어요. 지금 기록은 서버가 재시작되면 사라져요.'));
  if (!S.me) { kids.push(joinCard()); }
  if (S.me) {
    kids.push(h('div', { class: 'tabs', role: 'tablist', 'aria-label': '화면 고르기' }, ...TABS.map(([id, name]) =>
      h('button', { type: 'button', role: 'tab', 'aria-selected': String(S.tab === id), onclick: () => { S.tab = id; sess.set('rg:tab', id); render(); } }, name))));
  }
  if (!d) { kids.push(h('p', { class: 'muted' }, S.online ? '불러오는 중…' : '서버에 연결할 수 없어요. 잠시 뒤 다시 시도해요.')); setKids(main, kids); return; }
  const tab = S.me ? S.tab : 'dash';
  if (tab === 'dash') kids.push(...dashView());
  if (tab === 'games') kids.push(...gamesView());
  if (tab === 'gacha') kids.push(gachaView());
  if (location.hash === '#admin') kids.push(adminCard());
  setKids(main, kids);
}
// 같은 노드는 제자리에 두고(입력 중인 칸 포커스 유지) 나머지만 갈아끼움
function setKids(box, kids) {
  for (const el of [...box.children]) if (!kids.includes(el)) el.remove();
  kids.forEach((k, i) => { if (box.children[i] !== k) box.insertBefore(k, box.children[i] || null); });
}

const cache = {};
function joinCard() {
  if (cache.join) { cache.joinMsg.textContent = S.joinMsg; return cache.join; }
  const name = h('input', { class: 'field', id: 'j-name', maxlength: 12, autocomplete: 'nickname', placeholder: '예) 치이카와', value: (S.me && S.me.name) || '' });
  const pin = h('input', { class: 'field', id: 'j-pin', inputmode: 'numeric', pattern: '[0-9]*', maxlength: 4, autocomplete: 'off', placeholder: '숫자 4자리' });
  const go = (e) => { e.preventDefault(); join(name.value, pin.value.replace(/\D/g, '')); };
  cache.join = h('form', { class: 'card2 join', onsubmit: go },
    h('div', { class: 'card2-head' }, h('h3', {}, '입장하기'), h('span', { class: 'chip-s' }, '처음이면 바로 등록')),
    h('label', {}, '닉네임', name),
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
      h('span', { class: 'sub' }, `전체 ${rank}등 · 게임 ${me.plays}판 · 1등 게임 ${me.firsts}개 `, h('button', { class: 'linkbtn', type: 'button', onclick: () => { if (confirm('이 기기에서 로그아웃할까요?')) logout(); } }, '로그아웃'))));
  }
  // 코인 순위
  const r = d.rules;
  out.push(h('section', { class: 'card2' },
    h('div', { class: 'card2-head' }, h('h3', {}, '코인 순위'),
      h('div', { class: 'rules' }, h('span', { class: 'chip-s' }, `한 판 +${r.play}`), h('span', { class: 'chip-s' }, `1등 신기록 +${r.record}`), h('span', { class: 'chip-s' }, `뽑기 ${100 / r.odds}% ${r.jackpot}`))),
    d.players.length
      ? h('ol', { class: 'board coins' }, ...d.players.map((p, i) => rankRow(i, p.name, `${p.coins.toLocaleString()}코인`, `1등 ${p.firsts}개 · ${p.plays}판 · 뽑기 ${p.bets}번`, p.key === myKey())))
      : h('p', { class: 'muted' }, '아직 아무도 없어요. 첫 번째로 입장해 보세요!')));
  // 게임별 순위
  out.push(h('section', { class: 'card2' },
    h('div', { class: 'card2-head' }, h('h3', {}, '게임별 순위'), h('span', { class: 'muted' }, '누르면 바로 그 게임으로')),
    h('div', { class: 'gboards' }, ...GAMES.map((g) => {
      const list = d.best[g.id] || [];
      return h('button', { type: 'button', class: 'gcard', onclick: () => { if (!S.me) return; S.tab = 'games'; S.pick = g.id; sess.set('rg:tab', 'games'); sess.set('rg:pick', g.id); render(); scrollTo({ top: 0, behavior: 'smooth' }); } },
        h('h4', {}, icon(g.icon), g.name),
        list.length ? h('ol', { class: 'board' }, ...list.map((x, i) => rankRow(i, x.who, g.fmt(x.best), null, x.key === myKey()))) : h('p', { class: 'empty' }, '아직 기록 없음'));
    }))));
  out.push(feedCard());
  return out;
}
function feedCard() {
  const d = S.data;
  const label = { join: '입장', record: '1등', best: '신기록', jackpot: '당첨' };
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
    h('div', { class: 'card2-head' }, h('h3', {}, icon(g.icon), `${g.name} 랭킹`), h('span', { class: 'chip-s' }, `한 판 +1 · 1등 신기록 +100`)),
    h('p', { class: 'muted' }, g.desc),
    h('p', { class: 'st-me' }, `${top ? `방 최고 ${g.fmt(top.best)} (${top.who})` : '아직 기록 없음 · 첫 기록이 1등'} · 내 최고 ${myRec ? g.fmt(myRec.best) : '-'}`),
    h('button', { class: 'btn sun big', type: 'button', onclick: () => play(g.id) }, '도전'),
    msg ? h('p', { class: 'g-msg' + (/신기록|코인/.test(msg) ? ' good' : '') }, msg) : null,
    list.length ? h('ol', { class: 'board' }, ...list.map((x, i) => rankRow(i, x.who, g.fmt(x.best), ago(x.at), x.key === myKey()))) : null);
  return [tiles, card];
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
  return h('section', { class: 'card2 gacha' },
    h('h3', {}, '코인 뽑기'),
    h('p', { class: 'muted' }, `${r.bet}코인을 걸면 ${100 / r.odds}% 확률로 ${r.jackpot}코인, 나머지는 꽝`),
    slot,
    h('p', { class: 'stats' }, me ? `내 코인 ${me.coins.toLocaleString()} · 뽑기 ${me.bets}번` : ''),
    h('button', { class: 'btn sun big', type: 'button', disabled: S.gacha.busy || !me || me.coins < r.bet, onclick: gacha }, me && me.coins < r.bet ? '코인이 모자라요' : `${r.bet}코인 걸기`),
    err ? h('p', { class: 'g-msg bad' }, err) : null,
    jackpots.length ? h('p', { class: 'stats' }, `최근 당첨: ${jackpots.slice(0, 5).map((x) => `${x.who} (${ago(x.t)})`).join(', ')}`) : null);
}

function adminCard() {
  if (cache.admin) return cache.admin;
  const fb = backend.kind === 'firebase';
  const key = h('input', { class: 'field', type: 'password', placeholder: '관리자 키 (ADMIN_KEY)', value: sess.get('rg:admin') || '' });
  if (fb) key.hidden = true;
  const who = h('input', { class: 'field', placeholder: '닉네임' });
  const amt = h('input', { class: 'field', inputmode: 'numeric', placeholder: '코인 (+/-)' });
  const out = h('p', { class: 'g-msg' });
  const run = async (op, extra = {}, ask) => {
    if (ask && !confirm(ask)) return;
    sess.set('rg:admin', key.value);
    try { await backend.admin(op, { key: key.value, ...extra }); out.textContent = '완료'; } catch (ex) { out.textContent = ERR[ex.code] || ex.code; }
  };
  return (cache.admin = h('section', { class: 'card2 admin' },
    h('h3', {}, '관리자'), h('p', { class: 'muted' }, backend.adminHelp), fb ? h('p', { class: 'muted' }, `내 uid: ${backend.myUid() || '(먼저 입장)'}`) : null, key,
    h('div', { class: 'row' }, who, amt),
    h('div', { class: 'row' },
      h('button', { class: 'btn', type: 'button', onclick: () => run('coins', { target: who.value, amount: amt.value }) }, '코인 주기/빼기'),
      h('button', { class: 'btn danger', type: 'button', onclick: () => run('kick', { target: who.value }, `${who.value} 님과 기록을 지울까요?`) }, '참가자 지우기')),
    h('div', { class: 'row' },
      h('button', { class: 'btn danger', type: 'button', onclick: () => run('reset', {}, '모든 기록·코인을 0으로 돌릴까요? (참가자는 남음)') }, '시즌 초기화'),
      h('button', { class: 'btn danger', type: 'button', onclick: () => run('wipe', {}, '참가자까지 전부 지울까요?') }, '전부 지우기')),
    out));
}
addEventListener('hashchange', render);

render();
setInterval(() => { if (S.data && !S.playing && document.activeElement?.tagName !== 'INPUT') render(); }, 30000);
