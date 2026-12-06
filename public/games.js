// 힌트 잠금 미니게임 3종 — 301동 쌓기, 버스 피하기, 선물 받기 (캔버스)
// 그림은 전부 굿모닝 로고 스타일: 굵은 검정 외곽선, 노랑·흰색·빨강 단색.

const INK = '#111111';
const SUN = '#FCEA2B';
const MOUTH = '#EA5A47';
const WHITE = '#FFFFFF';
const FONT = '"S-Core Dream", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const P_EYES = new Path2D('M25.5 46 Q33.7 32 41.9 46 M58.1 46 Q66.3 32 74.5 46');
const P_MOUTH = new Path2D('M22 61 Q50 57 78 61 Q79 66 76 71 Q68 84 50 84.5 Q32 84 24 71 Q21 66 22 61 Z');
const P_TEETH = new Path2D('M24.6 63.3 Q50 60 75.4 63.3 Q75.2 67.4 73.8 70.6 Q50 73.6 26.2 70.6 Q24.8 67.4 24.6 63.3 Z');
const P_LINE = new Path2D('M26.2 70.8 Q50 74 73.8 70.8');
const P_HURT = new Path2D('M27 37 L39 47 M39 37 L27 47 M61 37 L73 47 M73 37 L61 47');

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}
function outline(ctx, fill, lw = 3) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.stroke();
}
// 로고 얼굴
function face(ctx, x, y, r, { hurt = false, rot = 0, skin = SUN } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(r / 44, r / 44);
  ctx.translate(-50, -50);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.arc(50, 50, 44, 0, Math.PI * 2);
  outline(ctx, skin, 4.6);
  ctx.lineWidth = 4.4;
  ctx.stroke(hurt ? P_HURT : P_EYES);
  ctx.fillStyle = MOUTH;
  ctx.fill(P_MOUTH);
  ctx.stroke(P_MOUTH);
  ctx.fillStyle = WHITE;
  ctx.fill(P_TEETH);
  ctx.lineWidth = 3.6;
  ctx.stroke(P_LINE);
  ctx.restore();
}
function heart(ctx, x, y, s, on) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 20, s / 20);
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.bezierCurveTo(-12, -2, -8, -12, 0, -6);
  ctx.bezierCurveTo(8, -12, 12, -2, 0, 6);
  ctx.closePath();
  ctx.lineJoin = 'round';
  outline(ctx, on ? MOUTH : WHITE, 2.6);
  ctx.restore();
}
function hearts(ctx, n, max = 3) {
  for (let i = 0; i < max; i++) heart(ctx, 22 + i * 26, 24, 22, i < n);
}
function cloud(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.arc(0, 0, 14, Math.PI * 0.5, Math.PI * 1.5);
  ctx.arc(16, -10, 16, Math.PI, Math.PI * 1.85);
  ctx.arc(36, -2, 13, Math.PI * 1.3, Math.PI * 0.5);
  ctx.closePath();
  outline(ctx, WHITE, 2.6 / s);
  ctx.restore();
}
function label(ctx, text, x, y, size, color = INK, align = 'center') {
  ctx.font = `900 ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 5);
  ctx.strokeStyle = WHITE;
  ctx.lineJoin = 'round';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}
function floatText(list, text, x, y, color = INK) { list.push({ text, x, y, life: 0.9, color }); }
function drawFloats(ctx, list, dt) {
  for (const f of list) {
    f.life -= dt;
    f.y -= 40 * dt;
    ctx.globalAlpha = clamp(f.life / 0.4, 0, 1);
    label(ctx, f.text, f.x, f.y, 22, f.color);
    ctx.globalAlpha = 1;
  }
  for (let i = list.length - 1; i >= 0; i--) if (list[i].life <= 0) list.splice(i, 1);
}

/* =================== 1. 301동 쌓기 =================== */
// endless: 랭킹용 (목표 없이 무너질 때까지)
function makeStack(api, { endless = false } = {}) {
  const GOAL = endless ? Infinity : 25;
  const label = (n) => (endless ? `${n}층` : `${n} / ${GOAL}층`);
  let W, H, FH, groundY, stack, cur, debris, falling, camY, floors, streak, floats, sunT, baseW;
  function reset() {
    ({ W, H } = api);
    FH = clamp(H / 15, 26, 40);
    groundY = H - 64;
    baseW = Math.min(W * 0.62, 260);
    stack = [{ x: (W - baseW) / 2, w: baseW, base: true }];
    debris = [];
    falling = null;
    camY = 0;
    floors = 0;
    streak = 0;
    floats = [];
    sunT = 0;
    cur = null;
    spawn();
    api.score(label(0));
  }
  const yOf = (i) => groundY - (i + 1) * FH + camY;
  function spawn() {
    const top = stack[stack.length - 1];
    const speed = Math.min(150 + floors * 24, 430);
    const fromLeft = floors % 2 === 0;
    cur = { x: fromLeft ? -top.w * 0.25 : W - top.w * 0.75, w: top.w, dir: fromLeft ? 1 : -1, speed };
  }
  function drop() {
    if (!cur || falling) return;
    const top = stack[stack.length - 1];
    const left = Math.max(cur.x, top.x);
    const right = Math.min(cur.x + cur.w, top.x + top.w);
    const ov = right - left;
    const y = yOf(stack.length);
    if (ov <= 2) {
      falling = { ...cur, y, vy: 0, rot: 0, vr: cur.dir * 2.4 };
      cur = null;
      floatText(floats, '무너짐', W / 2, y - 10, MOUTH);
      setTimeout(() => api.end(false), 900);
      return;
    }
    if (Math.abs(cur.x - top.x) <= Math.max(4, top.w * 0.035)) {
      streak++;
      const w = streak >= 3 ? Math.min(top.w + 10, baseW) : top.w;
      stack.push({ x: top.x - (w - top.w) / 2, w, perfect: true });
      floatText(floats, streak >= 3 ? '퍼펙트 x' + streak : '퍼펙트', W / 2, y - 6, '#B8860B');
    } else {
      streak = 0;
      stack.push({ x: left, w: ov });
      const piece = cur.x < top.x ? { x: cur.x, w: top.x - cur.x } : { x: right, w: cur.x + cur.w - right };
      debris.push({ ...piece, y, vy: -80, rot: 0, vr: (cur.x < top.x ? -1 : 1) * 3 });
    }
    floors++;
    api.score(label(floors));
    api.buzz(12);
    if (floors >= GOAL) {
      cur = null;
      floatText(floats, '301동 완공', W / 2, yOf(stack.length) - 20);
      setTimeout(() => api.end(true), 900);
      return;
    }
    spawn();
  }
  function update(dt) {
    if (cur) {
      cur.x += cur.dir * cur.speed * dt;
      if (cur.x + cur.w > W + cur.w * 0.25) cur.dir = -1;
      if (cur.x < -cur.w * 0.25) cur.dir = 1;
    }
    for (const d of debris) { d.vy += 1500 * dt; d.y += d.vy * dt; d.rot += d.vr * dt; }
    for (let i = debris.length - 1; i >= 0; i--) if (debris[i].y > H + 200) debris.splice(i, 1);
    if (falling) { falling.vy += 1500 * dt; falling.y += falling.vy * dt; falling.rot += falling.vr * dt; }
    const target = Math.max(0, (stack.length + 2) * FH - (groundY - H * 0.38));
    camY += (target - camY) * Math.min(1, dt * 5);
    sunT += (Math.min(1, floors / (endless ? 40 : GOAL)) - sunT) * Math.min(1, dt * 3);
  }
  function floorRect(ctx, x, y, w, h, i, perfect) {
    rr(ctx, x, y, w, h, 3);
    outline(ctx, WHITE, 3);
    const n = Math.max(1, Math.floor((w - 10) / 16));
    const gap = (w - n * 9) / (n + 1);
    for (let k = 0; k < n; k++) {
      rr(ctx, x + gap + k * (9 + gap), y + h * 0.26, 9, h * 0.46, 2);
      outline(ctx, (k + i) % 3 === 0 ? SUN : '#CFE3EF', 1.8);
    }
    if (perfect) { ctx.fillStyle = SUN; ctx.fillRect(x + 2, y + h - 5, w - 4, 3); }
  }
  function draw(ctx, dt) {
    // 하늘: 층이 오를수록 해가 뜬다
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#FFFDF0');
    g.addColorStop(1, '#FFE98A');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const sunY = H * 0.78 - sunT * H * 0.62;
    face(ctx, W * 0.8, sunY, Math.min(46, W * 0.11));
    cloud(ctx, W * 0.12, H * 0.2 + camY * 0.3, 1.1);
    cloud(ctx, W * 0.62, H * 0.34 + camY * 0.3, 0.8);
    cloud(ctx, W * 0.3, H * 0.02 + camY * 0.3 - 180, 1);
    // 땅
    ctx.fillStyle = '#DCEBCF';
    ctx.fillRect(0, groundY + camY, W, H);
    ctx.beginPath();
    ctx.moveTo(0, groundY + camY);
    ctx.lineTo(W, groundY + camY);
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.stroke();
    // 기단: 301동 현관
    const b = stack[0];
    const by = yOf(0);
    rr(ctx, b.x, by, b.w, FH, 3);
    outline(ctx, WHITE, 3);
    rr(ctx, b.x + b.w / 2 - 16, by + FH * 0.3, 32, FH * 0.7, 3);
    outline(ctx, '#CFE3EF', 2);
    rr(ctx, b.x + 8, by + 6, 46, FH * 0.5, 4);
    outline(ctx, SUN, 2.5);
    label(ctx, '301', b.x + 31, by + 6 + FH * 0.25, Math.min(16, FH * 0.42));
    for (let i = 1; i < stack.length; i++) floorRect(ctx, stack[i].x, yOf(i), stack[i].w, FH, i, stack[i].perfect);
    if (cur) floorRect(ctx, cur.x, yOf(stack.length) - FH * 0.15, cur.w, FH, stack.length, false);
    for (const d of [...debris, ...(falling ? [falling] : [])]) {
      ctx.save();
      ctx.translate(d.x + d.w / 2, d.y + FH / 2);
      ctx.rotate(d.rot);
      floorRect(ctx, -d.w / 2, -FH / 2, d.w, FH, 0, false);
      ctx.restore();
    }
    if (!cur && floors >= GOAL) {
      const t = stack[stack.length - 1];
      rr(ctx, t.x + t.w / 2 - 30, yOf(stack.length) + FH * 0.2, 60, FH * 0.75, 5);
      outline(ctx, SUN, 3);
      label(ctx, '301', t.x + t.w / 2, yOf(stack.length) + FH * 0.58, FH * 0.5);
    }
    drawFloats(ctx, floats, dt);
  }
  return {
    reset, update, draw,
    runBest: () => (endless ? floors : 0),
    down: drop,
    key: (k, down, rep) => { if (down && !rep && (k === ' ' || k === 'Enter' || k === 'ArrowDown')) drop(); },
    debug: () => ({ floors, cur, top: stack[stack.length - 1] }),
  };
}

/* =================== 2. 버스 피하기 =================== */
const BUS_KINDS = [
  { num: '5511', fill: '#3DA535', roof: '#68C05F', len: 1.75 },
  { num: '5513', fill: '#3DA535', roof: '#68C05F', len: 1.75 },
  { num: '5515', fill: '#3DA535', roof: '#68C05F', len: 1.75 },
  { num: '5516', fill: '#3DA535', roof: '#68C05F', len: 1.75 },
  { num: '관악02', fill: '#2E8A2A', roof: '#57A851', len: 1.35 },
  { num: '셔틀', fill: '#F2F3EF', roof: '#FFFFFF', len: 1.55, text: INK },
];
// endless: 랭킹용 (부딪힐 때까지, 30초가 지나도 계속 빨라짐)
function makeDodge(api, { endless = false } = {}) {
  const GOAL = endless ? Infinity : 30;
  const SPEED_X = 2.5; // 처음 버전 대비 2.5배
  let W, H, laneW, roadX, player, buses, t, spawnT, life, inv, shake, roll, floats, swipe, speed, lastFree;
  function reset() {
    ({ W, H } = api);
    laneW = Math.min(W / 3.3, 130);
    roadX = (W - laneW * 3) / 2;
    player = { lane: 1, x: roadX + laneW * 1.5, y: Math.min(H * 0.78, H - 150), r: laneW * 0.27 };
    buses = [];
    t = 0;
    spawnT = 0.7;
    life = 3;
    inv = 0;
    shake = 0;
    roll = 0;
    speed = 0;
    lastFree = 1;
    floats = [];
    api.score(endless ? '0.0초' : `${GOAL}초`);
  }
  const laneX = (i) => roadX + laneW * (i + 0.5);
  const dash = () => roll % 44;
  function move(d) { player.lane = clamp(player.lane + d, 0, 2); }
  // 버스를 한 줄씩 내려보낸다. 줄마다 빈 차선이 반드시 있고, 빈 차선은 직전 줄에서 한 칸 이내로만 옮겨 간다.
  function spawnRow(p) {
    const free = clamp(lastFree + Math.floor(Math.random() * 3) - 1, 0, 2);
    lastFree = free;
    const others = [0, 1, 2].filter((l) => l !== free);
    const lanes = Math.random() < 0.3 + p * 0.35 ? others : [others[Math.floor(Math.random() * 2)]];
    for (const lane of lanes) {
      const kind = BUS_KINDS[Math.floor(Math.random() * BUS_KINDS.length)];
      const h = laneW * kind.len;
      buses.push({ lane, kind, x: laneX(lane), y: -h - 10, w: laneW * 0.72, h });
    }
  }
  function update(dt) {
    t += dt;
    const p = Math.min(1, t / 30);
    // 12~20초에 서서히 줄여 20~30초 구간을 예전의 0.85배로 (갑자기 느려지지 않게)
    const ease = t <= 12 ? 1 : t >= 20 ? 0.85 : 1 - 0.15 * (t - 12) / 8;
    // 랭킹 모드는 30초 뒤에도 같은 기울기로 계속 빨라진다
    speed = SPEED_X * (300 + (endless ? t / 30 : p) * 260) * ease;
    roll += speed * dt;
    player.x += (laneX(player.lane) - player.x) * Math.min(1, dt * 28);
    spawnT -= dt;
    if (spawnT <= 0) {
      spawnRow(p);
      spawnT = (laneW * 1.75) / speed + Math.max(0.34, 0.66 - p * 0.32) + rand(0, 0.1);
    }
    for (const b of buses) b.y += speed * dt;
    for (let i = buses.length - 1; i >= 0; i--) if (buses[i].y > H + 40) buses.splice(i, 1);
    inv -= dt;
    shake -= dt;
    if (inv <= 0) {
      for (const b of buses) {
        const pr = player.r * 0.68;
        if (Math.abs(b.x - player.x) < b.w / 2 + pr * 0.8 && player.y + pr > b.y + 6 && player.y - pr < b.y + b.h - 6) {
          life--;
          inv = 1.3;
          shake = 0.3;
          api.buzz(80);
          floatText(floats, '쾅', player.x, player.y - player.r - 10, MOUTH);
          if (life <= 0) { api.end(false); return; }
          break;
        }
      }
    }
    if (endless) { api.score(`${(Math.floor(t * 10) / 10).toFixed(1)}초`); return; } // 기록과 같은 버림
    api.score(`${Math.max(0, Math.ceil(GOAL - t))}초`);
    if (t >= GOAL) api.end(true);
  }
  function bus(ctx, b) {
    const x = b.x - b.w / 2;
    rr(ctx, x, b.y, b.w, b.h, 12);
    outline(ctx, b.kind.fill, 3);
    rr(ctx, x + b.w * 0.14, b.y + b.h * 0.1, b.w * 0.72, b.h * 0.56, 6);
    outline(ctx, b.kind.roof, 2);
    rr(ctx, x + 5, b.y + b.h - b.h * 0.16, b.w - 10, b.h * 0.12, 4);
    outline(ctx, '#22322B', 2);
    ctx.fillStyle = INK;
    ctx.fillRect(x - 5, b.y + b.h - b.h * 0.2, 5, 9);
    ctx.fillRect(x + b.w, b.y + b.h - b.h * 0.2, 5, 9);
    ctx.font = `900 ${Math.min(22, b.w * (b.kind.num.length > 4 ? 0.2 : 0.27))}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = b.kind.text || WHITE;
    ctx.fillText(b.kind.num, b.x, b.y + b.h * 0.38);
  }
  function draw(ctx, dt) {
    ctx.save();
    if (shake > 0 && !reduced) ctx.translate(rand(-6, 6), rand(-6, 6));
    ctx.fillStyle = '#DCEBCF';
    ctx.fillRect(-10, -10, W + 20, H + 20);
    // 길가 나무
    for (let i = 0; i < 6; i++) {
      const yy = ((i * 160 + roll) % (H + 160)) - 80;
      for (const xx of [roadX * 0.45, W - roadX * 0.45]) {
        if (roadX < 34) continue;
        ctx.beginPath();
        ctx.arc(xx, yy, Math.min(24, roadX * 0.32), 0, Math.PI * 2);
        outline(ctx, '#7CC36E', 2.5);
      }
    }
    ctx.fillStyle = '#3A3A36';
    ctx.fillRect(roadX, -10, laneW * 3, H + 20);
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.strokeRect(roadX, -10, laneW * 3, H + 20);
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 4;
    ctx.setLineDash([22, 22]);
    ctx.lineDashOffset = -dash();
    for (let i = 1; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(roadX + laneW * i, -10);
      ctx.lineTo(roadX + laneW * i, H + 10);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const b of buses) bus(ctx, b);
    const blink = inv > 0 && Math.floor(inv * 12) % 2 === 0;
    if (!blink) face(ctx, player.x, player.y, player.r, { hurt: inv > 0.6 });
    ctx.restore();
    hearts(ctx, life);
    drawFloats(ctx, floats, dt);
  }
  return {
    reset, update, draw,
    runBest: () => (endless ? Math.floor(t * 10) : 0),
    down: (x, y) => { swipe = { x, y }; },
    up: (x) => {
      if (!swipe) return;
      const dx = x - swipe.x;
      if (Math.abs(dx) > 28) move(dx > 0 ? 1 : -1);
      else move(x < W / 2 ? -1 : 1);
      swipe = null;
    },
    key: (k, down, rep) => { if (!down || rep) return; if (k === 'ArrowLeft' || k === 'a') move(-1); if (k === 'ArrowRight' || k === 'd') move(1); },
    nudge: move,
    debug: () => ({ t, life, lane: player.lane, py: player.y, pr: player.r, speed, buses: buses.map((b) => ({ lane: b.lane, y: b.y, h: b.h })) }),
  };
}

/* =================== 3. 선물 받기 =================== */
const GIFT_COLORS = [[SUN, MOUTH], [MOUTH, SUN], [WHITE, MOUTH], ['#B5DAEF', SUN]];
function makeCatch(api) {
  const GOAL = 25;
  const SPEED_X = 2; // 처음 버전 대비 2배
  const LIVES = 1; // 알람시계 하나라도 받으면 실패
  let W, H, bag, items, caught, life, spawnT, floats, targetX, keys, shake;
  function reset() {
    ({ W, H } = api);
    bag = { x: W / 2, y: H - 92, w: Math.min(116, W * 0.3), h: 70 };
    targetX = bag.x;
    items = [];
    caught = 0;
    life = LIVES;
    spawnT = 0.4;
    floats = [];
    keys = { l: false, r: false };
    shake = 0;
    api.score(`0 / ${GOAL}개`);
  }
  const landAt = (it) => (bag.y - (it.y + it.s * 0.4)) / it.vy; // 가방 높이에 닿기까지 남은 초
  function drop(clock, d) {
    const s = clock ? 34 : rand(30, 40);
    const vy = SPEED_X * (170 + d * 190 + rand(0, 70));
    let x = rand(s, W - s);
    if (clock) {
      // 비슷한 때(±0.6초) 떨어지는 선물과 가방 한 개 폭 이상 떨어진 자리만 쓴다. 자리가 없으면 이번 시계는 건너뛴다
      const t = (bag.y - (-s + s * 0.4)) / vy;
      const near = items.filter((it) => !it.clock && Math.abs(landAt(it) - t) < 0.6);
      const ok = (cx) => near.every((g) => Math.abs(cx - g.x) >= bag.w * 1.15 + s);
      let tries = 0;
      while (!ok(x) && tries < 10) { x = rand(s, W - s); tries++; }
      if (!ok(x)) return null;
    }
    items.push({
      clock, s, x, y: -s, vy, rot: rand(-0.3, 0.3), vr: rand(-1.6, 1.6),
      c: GIFT_COLORS[Math.floor(Math.random() * GIFT_COLORS.length)],
    });
    return x;
  }
  // 선물 빈도는 그대로, 알람시계만 처음 버전의 2배 빈도로 따로 떨어진다
  function spawn() {
    const d = Math.min(1, caught / GOAL);
    const c = 0.24 + d * 0.14;
    if (Math.random() < 1 - c) drop(false, d);
    if (Math.random() < c * 2) drop(true, d);
  }
  function update(dt) {
    const d = Math.min(1, caught / GOAL);
    if (keys.l) targetX -= 1100 * dt;
    if (keys.r) targetX += 1100 * dt;
    targetX = clamp(targetX, bag.w / 2, W - bag.w / 2);
    bag.x += (targetX - bag.x) * Math.min(1, dt * 16);
    spawnT -= dt;
    if (spawnT <= 0) { spawn(); spawnT = 0.72 - d * 0.32 + rand(0, 0.18); }
    shake -= dt;
    for (const it of items) { it.y += it.vy * dt; it.rot += it.vr * dt; }
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      const inBag = it.y + it.s * 0.4 >= bag.y && it.y <= bag.y + 26 && Math.abs(it.x - bag.x) < bag.w / 2 + it.s * 0.15;
      if (inBag) {
        items.splice(i, 1);
        if (it.clock) {
          life--;
          shake = 0.3;
          api.buzz(80);
          floatText(floats, '늦잠', bag.x, bag.y - 20, MOUTH);
          if (life <= 0) { api.end(false); return; }
        } else {
          caught++;
          api.buzz(10);
          floatText(floats, '+1', bag.x, bag.y - 20);
          api.score(`${caught} / ${GOAL}개`);
          if (caught >= GOAL) { api.end(true); return; }
        }
      } else if (it.y > H + 50) items.splice(i, 1);
    }
  }
  function gift(ctx, it) {
    const s = it.s;
    ctx.save();
    ctx.translate(it.x, it.y);
    ctx.rotate(it.rot);
    rr(ctx, -s / 2, -s / 2 + 5, s, s - 5, 4);
    outline(ctx, it.c[0], 2.8);
    ctx.fillStyle = it.c[1];
    ctx.fillRect(-s * 0.1, -s / 2 + 6, s * 0.2, s - 7);
    ctx.strokeRect(-s * 0.1, -s / 2 + 6, s * 0.2, s - 7);
    rr(ctx, -s / 2 - 2, -s / 2, s + 4, 10, 3);
    outline(ctx, it.c[0], 2.8);
    ctx.beginPath();
    ctx.ellipse(-8, -s / 2 - 5, 8, 5, -0.5, 0, Math.PI * 2);
    ctx.ellipse(8, -s / 2 - 5, 8, 5, 0.5, 0, Math.PI * 2);
    outline(ctx, it.c[1], 2.4);
    ctx.restore();
  }
  function clock(ctx, it) {
    const s = it.s;
    ctx.save();
    ctx.translate(it.x, it.y);
    ctx.rotate(it.rot);
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(sx * s * 0.34, -s * 0.42, s * 0.16, 0, Math.PI * 2);
      outline(ctx, MOUTH, 2.4);
    }
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.48, 0, Math.PI * 2);
    outline(ctx, MOUTH, 3);
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.34, 0, Math.PI * 2);
    outline(ctx, WHITE, 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -s * 0.22);
    ctx.moveTo(0, 0);
    ctx.lineTo(s * 0.16, s * 0.06);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  }
  function drawBag(ctx) {
    const { x, y, w, h } = bag;
    ctx.beginPath();
    ctx.arc(x - w * 0.18, y + 2, w * 0.14, Math.PI, 0);
    ctx.arc(x + w * 0.18, y + 2, w * 0.14, Math.PI, 0);
    ctx.lineWidth = 4;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.lineTo(x + w / 2, y);
    ctx.lineTo(x + w / 2 - 6, y + h);
    ctx.lineTo(x - w / 2 + 6, y + h);
    ctx.closePath();
    ctx.lineJoin = 'round';
    outline(ctx, WHITE, 3.4);
    face(ctx, x, y + h * 0.52, Math.min(24, w * 0.21));
  }
  function draw(ctx, dt) {
    ctx.save();
    if (shake > 0 && !reduced) ctx.translate(rand(-6, 6), rand(-6, 6));
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#FFF6C2');
    g.addColorStop(1, '#FFFFFF');
    ctx.fillStyle = g;
    ctx.fillRect(-10, -10, W + 20, H + 20);
    face(ctx, W - 50, 58, 30);
    cloud(ctx, 40, 110, 1);
    cloud(ctx, W * 0.5, 70, 0.8);
    ctx.fillStyle = '#DCEBCF';
    ctx.fillRect(-10, H - 22, W + 20, 40);
    ctx.beginPath();
    ctx.moveTo(-10, H - 22);
    ctx.lineTo(W + 10, H - 22);
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.stroke();
    for (const it of items) (it.clock ? clock : gift)(ctx, it);
    drawBag(ctx);
    ctx.restore();
    hearts(ctx, life, LIVES);
    drawFloats(ctx, floats, dt);
  }
  return {
    reset, update, draw,
    down: (x) => { targetX = x; },
    move: (x, y, pressed) => { if (pressed || api.mouse) targetX = x; },
    key: (k, down) => { if (k === 'ArrowLeft' || k === 'a') keys.l = down; if (k === 'ArrowRight' || k === 'd') keys.r = down; },
    debug: () => ({ caught, life, bag: { x: bag.x, y: bag.y, w: bag.w }, items: items.map((i) => ({ x: i.x, y: i.y, vy: i.vy, clock: i.clock, s: i.s })) }),
  };
}

/* =================== 4. 별 잇기 (순서 기억, 어려움) =================== */
// 별 7개가 반짝인 순서를 그대로 누른다. 3개부터 시작해 단계마다 1개씩 늘고 재생이 빨라진다. 8개 성공 시 클리어, 한 번 틀리면 실패.
const STAR_LAYOUT = [[0.12, 0.34], [0.27, 0.27], [0.41, 0.36], [0.55, 0.42], [0.6, 0.66], [0.84, 0.7], [0.88, 0.45]];
function starPath(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr2 = i % 2 ? r * 0.46 : r;
    ctx.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2);
  }
  ctx.closePath();
}
function makeStars(api) {
  // 단계마다 완전히 새 순서: 1단계 3개 ... 12단계 14개. 틀리면 그 단계부터 다시 (창을 닫아도 이어서)
  const START = 3;
  const STAGES = 12;
  const CHECK = 8;
  const UNLOCK_LEN = 8;
  const saved = () => clamp(Number(api.mem && api.mem.get()) || 0, 0, STAGES);
  let W, H, stars, seq, stage, mode, timer, showI, idx, floats, twinkles, wrong, R, runBest = 0;
  function reset() {
    ({ W, H } = api);
    R = clamp(Math.min(W, H) * 0.06, 18, 30);
    const top = H * 0.16;
    const span = H * 0.62;
    stars = STAR_LAYOUT.map(([x, y]) => ({ x: W * 0.08 + x * W * 0.84, y: top + (y - 0.2) * span * 1.5, lit: 0 }));
    twinkles = Array.from({ length: 46 }, () => ({ x: Math.random() * W, y: Math.random() * H * 0.9, r: rand(0.6, 1.8), p: rand(0, 6) }));
    stage = saved() >= 1 ? saved() : 1;
    runBest = 0;
    seq = newSeq(START + stage - 1);
    mode = 'wait';
    timer = 1;
    idx = 0;
    floats = [];
    wrong = -1;
    score();
  }
  function newSeq(len) {
    const out = [];
    while (out.length < len) {
      const n = Math.floor(Math.random() * stars.length);
      if (out.length && n === out[out.length - 1]) continue; // 같은 별 연속은 빼서 깜빡임이 구분되게
      out.push(n);
    }
    // 직전 단계 순서의 앞부분을 그대로 이어 쓰지 않게 첫 별을 다르게 한다
    if (seq && seq.length && out[0] === seq[0]) out[0] = (out[0] + 1 + Math.floor(Math.random() * (stars.length - 2))) % stars.length;
    if (out[1] === out[0]) out[1] = (out[1] + 1) % stars.length;
    return out;
  }
  const level = () => stage;
  const score = () => api.score(`${stage} / ${STAGES}단계`);
  function update(dt) {
    for (const s of stars) s.lit = Math.max(0, s.lit - dt);
    timer -= dt;
    if (mode === 'wait' && timer <= 0) { mode = 'show'; showI = 0; timer = 0.2; }
    if (mode === 'show' && timer <= 0) {
      if (showI < seq.length) {
        const on = Math.max(0.26, 0.5 - level() * 0.035);
        stars[seq[showI]].lit = on;
        showI++;
        timer = on + Math.max(0.1, 0.22 - level() * 0.015);
      } else { mode = 'input'; idx = 0; }
    }
  }
  function tap(x, y) {
    if (mode !== 'input') return;
    let best = -1;
    let bd = R * 1.9;
    stars.forEach((s, i) => { const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = i; } });
    if (best < 0) return;
    stars[best].lit = 0.22;
    if (best !== seq[idx]) {
      wrong = best;
      if (api.mem) api.mem.set(stage);
      api.buzz(120);
      floatText(floats, '순서 틀림', stars[best].x, stars[best].y - R - 12, MOUTH);
      mode = 'done';
      setTimeout(() => api.end(false), 700);
      return;
    }
    idx++;
    api.buzz(8);
    if (idx === seq.length) {
      if (stage >= STAGES) { runBest = Math.max(runBest, seq.length); mode = 'done'; floatText(floats, '완성', W / 2, H * 0.12); if (api.mem) api.mem.set(0); setTimeout(() => api.end(true), 600); return; }
      const cleared = seq.length;
      runBest = Math.max(runBest, cleared);
      stage++;
      if (api.mem) api.mem.set(stage);
      // 별 8개 순서 성공: 특별 미션 해금 (게임은 계속)
      if (cleared === UNLOCK_LEN && api.milestone) api.milestone();
      floatText(floats, stage === CHECK ? '체크포인트' : '좋아', W / 2, H * 0.12, cleared === UNLOCK_LEN ? MOUTH : INK);
      seq = newSeq(START + stage - 1);
      score();
      mode = 'wait';
      timer = 0.9;
    }
  }
  function draw(ctx, dt) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#121833');
    g.addColorStop(1, '#2E2763');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const now = performance.now() / 1000;
    for (const t of twinkles) {
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(now * 1.6 + t.p);
      ctx.fillStyle = WHITE;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // 잠든 달: 별을 다 이으면 아침
    face(ctx, W - 46, 52, 26, { skin: '#F4EBC0' });
    ctx.strokeStyle = 'rgba(255,255,255,.22)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    stars.forEach((s, i) => (i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y)));
    ctx.lineTo(stars[3].x, stars[3].y);
    ctx.stroke();
    ctx.setLineDash([]);
    stars.forEach((s, i) => {
      const on = s.lit > 0;
      if (on) {
        ctx.fillStyle = 'rgba(252,234,43,.25)';
        ctx.beginPath();
        ctx.arc(s.x, s.y, R * 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
      starPath(ctx, s.x, s.y, on ? R * 1.25 : R);
      ctx.lineJoin = 'round';
      outline(ctx, i === wrong ? MOUTH : on ? SUN : '#8C8AB0', 3);
    });
    const msg = mode === 'input' ? '같은 순서로 탭' : mode === 'show' || mode === 'wait' ? '순서 기억' : '';
    if (msg) {
      ctx.font = `900 18px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = WHITE;
      ctx.fillText(msg, W / 2, H - 46);
      for (let i = 0; i < seq.length; i++) {
        ctx.beginPath();
        ctx.arc(W / 2 + (i - (seq.length - 1) / 2) * 16, H - 22, 5, 0, Math.PI * 2);
        ctx.fillStyle = mode === 'input' && i < idx ? SUN : 'rgba(255,255,255,.3)';
        ctx.fill();
      }
    }
    drawFloats(ctx, floats, dt);
  }
  return {
    reset, update, draw,
    down: tap,
    key: (k, down) => { if (down && /^[1-7]$/.test(k)) tap(stars[+k - 1].x, stars[+k - 1].y); },
    note: () => (saved() > 1 ? `${saved()}단계부터 이어서` : ''),
    restart: () => { if (api.mem) api.mem.set(1); },
    runBest: () => runBest,
    debug: () => ({ mode, stage, seq: [...seq], idx, stars: stars.map((s) => [s.x, s.y]) }),
  };
}

/* =================== 랭킹 게임 A. 관악 계단 오르기 =================== */
// 다음 계단 방향(← →)을 눌러 오른다. 시간 막대는 오를수록 빨리 준다. 기록 = 계단 수
function makeStairs(api) {
  let W, H, steps, pos, time, cam, floats, fallT, fallVy, fallY, bob, keysUp;
  function gen(n) {
    while (steps.length < n) {
      const last = steps[steps.length - 1];
      const prev = steps.length > 1 ? last - steps[steps.length - 2] : 1;
      const dir = Math.random() < 0.68 ? prev : -prev;
      steps.push(last + dir);
    }
  }
  function reset() {
    ({ W, H } = api);
    steps = [0, 1];
    gen(40);
    pos = 0;
    time = 1;
    cam = { x: 0, y: 0 };
    floats = [];
    fallT = 0;
    fallVy = 0;
    fallY = 0;
    bob = 0;
    keysUp = true;
    api.score('0계단');
  }
  const SW = () => Math.min(W * 0.2, 86);
  const SH = () => SW() * 0.46;
  function step(dir) {
    if (fallT) return;
    const want = steps[pos + 1] - steps[pos];
    if (dir !== want) {
      fallT = 0.0001;
      fallVy = -260;
      floatText(floats, '헛디딤', W / 2, H * 0.4, MOUTH);
      api.buzz(60);
      return;
    }
    pos++;
    gen(pos + 40);
    time = Math.min(1, time + 0.12);
    bob = 1;
    api.buzz(6);
    api.score(`${pos}계단`);
    if (pos % 50 === 0) floatText(floats, `${pos}계단`, W / 2, H * 0.3);
  }
  function update(dt) {
    if (fallT) {
      fallT += dt;
      fallVy += 1500 * dt;
      fallY += fallVy * dt;
      if (fallT > 0.8) api.end(false);
      return;
    }
    // 시간 막대: 처음엔 초당 26%, 계단이 쌓일수록 빨리 준다 (최대 초당 95%)
    time -= Math.min(0.95, 0.26 + pos * 0.0045) * dt;
    if (time <= 0) { time = 0; fallT = 0.0001; fallVy = -200; floatText(floats, '숨참', W / 2, H * 0.4, MOUTH); return; }
    cam.x += (steps[pos] - cam.x) * Math.min(1, dt * 10);
    cam.y += (pos - cam.y) * Math.min(1, dt * 10);
    bob = Math.max(0, bob - dt * 6);
  }
  function sx(i) { return W / 2 + (steps[i] - cam.x) * SW(); }
  function sy(i) { return H * 0.66 - (i - cam.y) * SH(); }
  function draw(ctx, dt) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#FFF7D6');
    g.addColorStop(1, '#FFE27A');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // 관악산 능선
    ctx.beginPath();
    ctx.moveTo(0, H * 0.5);
    for (let x = 0; x <= W; x += W / 8) ctx.lineTo(x, H * 0.5 - Math.abs(Math.sin((x / W) * 5.2 + 1.3)) * H * 0.12);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fillStyle = 'rgba(17,17,17,.07)';
    ctx.fill();
    const sw = SW();
    const sh = SH();
    for (let i = Math.max(0, pos - 8); i < pos + 18; i++) {
      const x = sx(i);
      const y = sy(i);
      if (y < -sh || y > H + sh) continue;
      rr(ctx, x - sw / 2, y, sw, sh * 0.78, 5);
      outline(ctx, i === pos + 1 ? '#FFFFFF' : '#F2EEE2', 2.6);
      ctx.fillStyle = i % 10 === 0 ? MOUTH : SUN;
      ctx.fillRect(x - sw / 2 + 3, y + 3, sw - 6, 4);
    }
    // 나
    const px = sx(pos);
    const py = sy(pos) - SW() * 0.32 - bob * 6 + fallY;
    face(ctx, px, py, SW() * 0.34, { hurt: !!fallT, rot: fallT ? fallT * 4 : 0 });
    // 시간 막대
    const bw = Math.min(W - 40, 320);
    rr(ctx, (W - bw) / 2, 16, bw, 16, 8);
    outline(ctx, WHITE, 2.6);
    rr(ctx, (W - bw) / 2 + 3, 19, Math.max(0, (bw - 6) * time), 10, 5);
    ctx.fillStyle = time < 0.3 ? MOUTH : '#2E9E5B';
    ctx.fill();
    label(ctx, `${pos}`, W / 2, H * 0.16, 44);
    drawFloats(ctx, floats, dt);
  }
  return {
    reset, update, draw,
    runBest: () => pos,
    nudge: (dir) => step(dir),
    down: (x) => step(x < W / 2 ? -1 : 1),
    key: (k, down, rep) => { if (!down || rep) return; if (k === 'ArrowLeft' || k === 'a') step(-1); if (k === 'ArrowRight' || k === 'd') step(1); },
    debug: () => ({ pos, next: steps[pos + 1] - steps[pos], time, falling: !!fallT }),
  };
}

/* =================== 랭킹 게임 B. 까치 날리기 =================== */
// 탭하면 날갯짓. 건물 사이 틈을 지나면 1점. 지날수록 조금씩 빨라지고 틈이 좁아진다
function makeFlap(api) {
  let W, H, bird, cols, passed, speed, floats, dead, deadT, ground, started;
  function reset() {
    ({ W, H } = api);
    ground = H - 46;
    bird = { x: W * 0.3, y: H * 0.42, vy: 0, r: Math.max(13, Math.min(W, H) * 0.035), rot: 0 };
    cols = [];
    passed = 0;
    speed = W * 0.38 + 120;
    floats = [];
    dead = false;
    deadT = 0;
    started = false;
    for (let i = 0; i < 4; i++) addCol(W * 1.05 + i * colGap());
    api.score('0개');
  }
  const colGap = () => Math.max(250, W * 0.74);
  const gapSize = () => Math.max(H * 0.22, H * 0.33 - passed * H * 0.0022);
  function addCol(x) {
    const gap = gapSize();
    // 앞 틈과 높이 차이를 화면의 18% 안으로 (갑자기 위아래로 크게 뛰지 않게)
    const prev = cols.length ? cols[cols.length - 1].top : (ground - gap) / 2;
    const top = clamp(prev + rand(-H * 0.18, H * 0.18), H * 0.1, ground - gap - H * 0.08);
    cols.push({ x, w: Math.max(58, W * 0.16), top, gap, done: false, win: Math.floor(rand(0, 3)) });
  }
  function flap() {
    if (dead) return;
    started = true;
    bird.vy = -Math.max(360, H * 0.56);
    api.buzz(4);
  }
  function update(dt) {
    if (dead) { deadT += dt; bird.vy += H * 2.4 * dt; bird.y = Math.min(ground - bird.r, bird.y + bird.vy * dt); bird.rot = Math.min(1.5, bird.rot + dt * 6); if (deadT > 0.9) api.end(false); return; }
    if (!started) { bird.y = H * 0.42 + Math.sin(performance.now() / 260) * 6; return; }
    bird.vy += H * 1.85 * dt;
    bird.y += bird.vy * dt;
    bird.rot = clamp(bird.vy / 900, -0.5, 1.2);
    const v = speed * (1 + Math.min(0.6, passed * 0.012));
    for (const c of cols) c.x -= v * dt;
    if (cols[0] && cols[0].x + cols[0].w < -10) { cols.shift(); addCol(cols[cols.length - 1].x + colGap()); }
    for (const c of cols) {
      if (!c.done && c.x + c.w < bird.x - bird.r) { c.done = true; passed++; api.score(`${passed}개`); if (passed % 10 === 0) floatText(floats, `${passed}개`, W / 2, H * 0.3); }
      const inX = bird.x + bird.r * 0.8 > c.x && bird.x - bird.r * 0.8 < c.x + c.w;
      if (inX && (bird.y - bird.r * 0.8 < c.top || bird.y + bird.r * 0.8 > c.top + c.gap)) crash();
    }
    if (bird.y + bird.r > ground || bird.y - bird.r < 0) crash();
  }
  function crash() {
    if (dead) return;
    dead = true;
    api.buzz(70);
    floatText(floats, '쿵', bird.x, bird.y - 30, MOUTH);
  }
  function building(ctx, x, y, w, h, flip, win) {
    rr(ctx, x, y, w, h, 6);
    outline(ctx, WHITE, 3);
    const cols2 = 2 + (w > 70 ? 1 : 0);
    const ww = (w - 16) / cols2 - 6;
    for (let r = 0; r * 22 + 14 < h - 10; r++) {
      for (let c = 0; c < cols2; c++) {
        const wy = flip ? y + h - 22 - r * 22 : y + 12 + r * 22;
        rr(ctx, x + 10 + c * (ww + 6), wy, ww, 12, 2);
        outline(ctx, (r + c + win) % 4 === 0 ? SUN : '#CFE3EF', 1.6);
      }
    }
  }
  function magpie(ctx) {
    ctx.save();
    ctx.translate(bird.x, bird.y);
    ctx.rotate(bird.rot);
    const r = bird.r;
    // 꼬리
    ctx.beginPath(); ctx.moveTo(-r * 0.6, 0); ctx.lineTo(-r * 2.1, -r * 0.35); ctx.lineTo(-r * 2.0, r * 0.25); ctx.closePath(); outline(ctx, INK, 2);
    // 몸
    ctx.beginPath(); ctx.ellipse(0, 0, r * 1.15, r * 0.9, 0, 0, Math.PI * 2); outline(ctx, INK, 2.4);
    ctx.beginPath(); ctx.ellipse(r * 0.15, r * 0.32, r * 0.75, r * 0.45, 0, 0, Math.PI * 2); ctx.fillStyle = WHITE; ctx.fill();
    // 날개
    const flapA = Math.sin(performance.now() / 70) * (bird.vy < 0 ? 0.7 : 0.25);
    ctx.save(); ctx.rotate(-0.4 + flapA); ctx.beginPath(); ctx.ellipse(-r * 0.2, -r * 0.2, r * 0.85, r * 0.42, 0, 0, Math.PI * 2); outline(ctx, '#2F5FA8', 2); ctx.restore();
    // 눈·부리
    ctx.beginPath(); ctx.arc(r * 0.55, -r * 0.25, r * 0.17, 0, Math.PI * 2); ctx.fillStyle = WHITE; ctx.fill();
    ctx.beginPath(); ctx.moveTo(r * 1.05, -r * 0.1); ctx.lineTo(r * 1.6, r * 0.05); ctx.lineTo(r * 1.05, r * 0.2); ctx.closePath(); outline(ctx, SUN, 1.8);
    ctx.restore();
  }
  function draw(ctx, dt) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#DFF1FB');
    g.addColorStop(1, '#FFF4C2');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const cx = W + 60 - ((performance.now() / 40) % (W + 180));
    cloud(ctx, cx, H * 0.18, 1);
    cloud(ctx, ((cx + W * 0.55) % (W + 180)) - 60, H * 0.32, 0.7);
    for (const c of cols) {
      building(ctx, c.x, -6, c.w, c.top + 6, true, c.win);
      building(ctx, c.x, c.top + c.gap, c.w, ground - (c.top + c.gap) + 6, false, c.win + 1);
    }
    ctx.fillStyle = '#7CB66A';
    ctx.fillRect(0, ground, W, H - ground);
    ctx.fillStyle = INK;
    ctx.fillRect(0, ground, W, 3);
    magpie(ctx);
    label(ctx, `${passed}`, W / 2, H * 0.12, 44);
    if (!started && !dead) label(ctx, '탭해서 날기', W / 2, H * 0.6, 22);
    drawFloats(ctx, floats, dt);
  }
  return {
    reset, update, draw,
    runBest: () => passed,
    down: () => flap(),
    key: (k, down, rep) => { if (down && !rep && (k === ' ' || k === 'ArrowUp' || k === 'Enter' || k === 'w')) flap(); },
    debug: () => ({ bird: { x: bird.x, y: bird.y, vy: bird.vy, r: bird.r }, cols: cols.map((c) => ({ x: c.x, w: c.w, top: c.top, gap: c.gap })), H, ground, passed, dead }),
  };
}

/* =================== 랭킹 게임 C. 알람 끄기 =================== */
// 3×3 베개 위에서 울리는 알람을 다 울리기 전에 탭해서 끈다. 놓치거나 빈 베개를 누르면 하트 -1 (3개). 기록 = 끈 알람 수
function makeAlarm(api) {
  let W, H, slots, alarms, off, life, spawnT, floats, elapsed, shake;
  function reset() {
    ({ W, H } = api);
    const size = Math.min(W - 32, H - 150);
    const cell = size / 3;
    const ox = (W - size) / 2;
    const oy = Math.max(70, (H - size) / 2 + 20);
    slots = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) slots.push({ x: ox + c * cell + cell / 2, y: oy + r * cell + cell / 2, r: cell * 0.4 });
    alarms = [];
    off = 0;
    life = 3;
    spawnT = 0.6;
    floats = [];
    elapsed = 0;
    shake = 0;
    api.score('0개');
  }
  // 끈 수가 늘수록 더 짧게 울리고 더 자주, 여러 개가 한꺼번에 나온다 (울리는 시간은 처음 버전의 1/1.3)
  const ringDur = () => Math.max(0.48, (1.7 - off * 0.016) / 1.3);
  const gapDur = () => Math.max(0.3, 0.82 - off * 0.008);
  const burst = () => 1 + (Math.random() < Math.min(0.8, 0.4 + off * 0.01) ? 1 : 0) + (Math.random() < Math.min(0.55, Math.max(0, (off - 15) * 0.012)) ? 1 : 0) + (Math.random() < Math.min(0.35, Math.max(0, (off - 40) * 0.008)) ? 1 : 0);
  function spawn() {
    const free = slots.map((_, i) => i).filter((i) => !alarms.some((a) => a.slot === i));
    if (!free.length) return;
    const slot = free[Math.floor(Math.random() * free.length)];
    alarms.push({ slot, left: ringDur(), dur: ringDur(), pop: 0 });
  }
  function hit(i) {
    if (life <= 0) return;
    const a = alarms.find((x) => x.slot === i);
    const s = slots[i];
    if (a) {
      alarms = alarms.filter((x) => x !== a);
      off++;
      api.score(`${off}개`);
      api.buzz(8);
      floatText(floats, off % 25 === 0 ? `${off}개` : '끔', s.x, s.y - s.r, off % 25 === 0 ? INK : '#2E9E5B');
    } else {
      miss(s, '헛손질');
    }
  }
  function miss(s, text) {
    life--;
    shake = 0.25;
    api.buzz(50);
    floatText(floats, text, s.x, s.y - s.r, MOUTH);
    if (life <= 0) setTimeout(() => api.end(false), 500);
  }
  function update(dt) {
    if (life <= 0) return;
    elapsed += dt;
    shake = Math.max(0, shake - dt);
    spawnT -= dt;
    if (spawnT <= 0) { for (let n = burst(); n > 0; n--) spawn(); spawnT = gapDur() * rand(0.8, 1.2); }
    for (const a of alarms) { a.left -= dt; a.pop = Math.min(1, a.pop + dt * 8); }
    for (const a of alarms.filter((x) => x.left <= 0)) { alarms = alarms.filter((x) => x !== a); miss(slots[a.slot], '늦잠'); if (life <= 0) break; }
  }
  function clockDraw(ctx, s, a) {
    const ring = Math.sin(performance.now() / 32) * 0.18;
    const r = s.r * 0.62 * (0.6 + 0.4 * a.pop);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(ring);
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * r * 0.62, -r * 0.86, r * 0.32, 0, Math.PI * 2); outline(ctx, SUN, 2.4); }
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); outline(ctx, MOUTH, 3);
    ctx.beginPath(); ctx.arc(0, 0, r * 0.74, 0, Math.PI * 2); outline(ctx, WHITE, 2);
    // 남은 시간 (줄어드는 원호)
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r * 0.74, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (a.left / a.dur)); ctx.closePath();
    ctx.fillStyle = a.left / a.dur < 0.35 ? 'rgba(234,90,71,.35)' : 'rgba(252,234,43,.55)'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r * 0.5); ctx.moveTo(0, 0); ctx.lineTo(r * 0.36, 0); ctx.stroke();
    ctx.restore();
  }
  function draw(ctx, dt) {
    ctx.fillStyle = '#FFF4C2';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    if (shake) ctx.translate(rand(-5, 5), rand(-3, 3));
    for (const [i, s] of slots.entries()) {
      rr(ctx, s.x - s.r, s.y - s.r * 0.7, s.r * 2, s.r * 1.4, s.r * 0.45);
      outline(ctx, WHITE, 2.6);
      label(ctx, String(i + 1), s.x - s.r * 0.72, s.y - s.r * 0.46, 12, '#9A9A90');
    }
    for (const a of alarms) clockDraw(ctx, slots[a.slot], a);
    ctx.restore();
    hearts(ctx, life);
    label(ctx, `${off}`, W / 2, 34, 36);
    drawFloats(ctx, floats, dt);
  }
  function tap(x, y) {
    let best = -1;
    let bd = Infinity;
    for (const [i, s] of slots.entries()) { const d = Math.hypot(x - s.x, y - s.y); if (d < bd) { bd = d; best = i; } }
    if (best >= 0 && bd < slots[best].r * 1.15) hit(best);
  }
  return {
    reset, update, draw,
    runBest: () => off,
    down: tap,
    key: (k, down, rep) => { if (down && !rep && /^[1-9]$/.test(k)) hit(Number(k) - 1); },
    debug: () => ({ off, life, alarms: alarms.map((a) => ({ slot: a.slot, left: a.left })), slots: slots.map((s) => [s.x, s.y]) }),
  };
}

/* =================== 랭킹 게임 D. 셔틀 타이밍 =================== */
// 오가는 셔틀이 정류장 칸 안에 있을 때 탭. 칸은 좁아지고 셔틀은 빨라진다. 하트 3
function makeShuttle(api) {
  let W, H, x, dir, zone, score, life, floats, flash, roadY;
  function newZone() {
    const w = Math.max(W * 0.075, W * 0.26 - score * W * 0.007);
    zone = { x: rand(24, W - 24 - w), w };
  }
  function reset() {
    ({ W, H } = api);
    roadY = H * 0.55;
    x = 30;
    dir = 1;
    score = 0;
    life = 3;
    floats = [];
    flash = 0;
    newZone();
    api.score('0번');
  }
  const speed = () => Math.min(W * 1.7, W * (0.5 + score * 0.035));
  function tap() {
    if (life <= 0) return;
    const busW = 54;
    const cx = x + busW / 2;
    if (cx >= zone.x && cx <= zone.x + zone.w) {
      score++;
      api.score(`${score}번`);
      api.buzz(8);
      const perfect = Math.abs(cx - (zone.x + zone.w / 2)) < zone.w * 0.18;
      floatText(floats, perfect ? '딱!' : '탑승', cx, roadY - 60, perfect ? '#B8860B' : '#2E9E5B');
      newZone();
    } else {
      life--;
      flash = 0.3;
      api.buzz(50);
      floatText(floats, '놓침', cx, roadY - 60, MOUTH);
      if (life <= 0) setTimeout(() => api.end(false), 600);
    }
  }
  function update(dt) {
    if (life <= 0) return;
    x += dir * speed() * dt;
    if (x > W - 54 - 8) { x = W - 54 - 8; dir = -1; }
    if (x < 8) { x = 8; dir = 1; }
    flash = Math.max(0, flash - dt);
  }
  function draw(ctx, dt) {
    ctx.fillStyle = flash ? '#FFE1DC' : '#FFF7D6';
    ctx.fillRect(0, 0, W, H);
    cloud(ctx, W * 0.2, H * 0.2, 1);
    cloud(ctx, W * 0.72, H * 0.14, 0.8);
    // 도로
    ctx.fillStyle = '#3A3D44';
    ctx.fillRect(0, roadY + 20, W, 46);
    ctx.fillStyle = SUN;
    for (let i = 0; i < W; i += 40) ctx.fillRect(i, roadY + 41, 22, 4);
    // 정류장 칸
    rr(ctx, zone.x, roadY - 34, zone.w, 54, 8);
    ctx.fillStyle = 'rgba(46,158,91,.25)';
    ctx.fill();
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#2E9E5B';
    ctx.stroke();
    ctx.setLineDash([]);
    label(ctx, '정류장', zone.x + zone.w / 2, roadY - 46, 14, '#2E9E5B');
    // 셔틀
    rr(ctx, x, roadY - 26, 54, 40, 8);
    outline(ctx, SUN, 3);
    rr(ctx, x + 7, roadY - 20, 40, 14, 3);
    outline(ctx, WHITE, 2);
    for (const wx of [x + 12, x + 42]) { ctx.beginPath(); ctx.arc(wx, roadY + 16, 6, 0, Math.PI * 2); outline(ctx, INK, 2); }
    hearts(ctx, life);
    label(ctx, `${score}`, W / 2, H * 0.16, 44);
    label(ctx, '정류장 칸에 들어오면 탭', W / 2, H * 0.82, 16, '#6B6B60');
    drawFloats(ctx, floats, dt);
  }
  return {
    reset, update, draw,
    runBest: () => score,
    down: () => tap(),
    key: (k, down, rep) => { if (down && !rep && (k === ' ' || k === 'Enter')) tap(); },
    debug: () => ({ x: x + 27, zone, score, life }),
  };
}

/* =================== 랭킹 게임 E. 아아 따르기 =================== */
// 꾹 누르는 동안 커피가 차오른다. 손을 떼서 목표선 범위에 맞추면 성공. 넘치면 바로 끝, 범위 밖이면 하트 -1
function makeCoffee(api) {
  let W, H, level, target, tol, pouring, score, life, floats, state, waitT, cup;
  function nextCup() {
    target = rand(0.35, 0.88);
    tol = Math.max(0.022, 0.09 - score * 0.003);
    level = 0;
    state = 'ready';
  }
  function reset() {
    ({ W, H } = api);
    const cw = Math.min(W * 0.42, 190);
    const ch = Math.min(H * 0.48, 300);
    cup = { x: (W - cw) / 2, y: H * 0.3, w: cw, h: ch };
    score = 0;
    life = 3;
    floats = [];
    pouring = false;
    waitT = 0;
    nextCup();
    api.score('0잔');
  }
  const rate = () => Math.min(1.25, 0.42 + score * 0.022);
  function judge() {
    const d = Math.abs(level - target);
    if (d <= tol) {
      score++;
      api.score(`${score}잔`);
      api.buzz(8);
      floatText(floats, d <= tol / 3 ? '완벽' : '좋아', W / 2, cup.y - 20, d <= tol / 3 ? '#B8860B' : '#2E9E5B');
    } else {
      life--;
      api.buzz(50);
      floatText(floats, level < target ? '모자람' : '많음', W / 2, cup.y - 20, MOUTH);
    }
    state = 'wait';
    waitT = 0.55;
    if (life <= 0) setTimeout(() => api.end(false), 600);
  }
  function update(dt) {
    if (life <= 0) return;
    if (state === 'wait') { waitT -= dt; if (waitT <= 0) nextCup(); return; }
    if (pouring && state === 'pour') {
      level += rate() * dt;
      if (level >= 1) { level = 1; life = 0; state = 'over'; floatText(floats, '넘침!', W / 2, cup.y - 20, MOUTH); api.buzz(80); setTimeout(() => api.end(false), 700); }
    }
  }
  function draw(ctx, dt) {
    ctx.fillStyle = '#FFF7E8';
    ctx.fillRect(0, 0, W, H);
    const { x, y, w, h } = cup;
    // 커피
    const fh = h * level;
    ctx.save();
    rr(ctx, x, y, w, h, 14);
    ctx.clip();
    ctx.fillStyle = '#6B3E26';
    ctx.fillRect(x, y + h - fh, w, fh);
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    for (let i = 0; i < 3; i++) { rr(ctx, x + 14 + i * (w / 3.4), y + h - fh + 8 + (i % 2) * 10, w / 5, w / 5, 5); ctx.fill(); }
    ctx.restore();
    // 목표 범위
    const ty = y + h - h * target;
    ctx.fillStyle = 'rgba(252,234,43,.55)';
    ctx.fillRect(x - 10, ty - h * tol, w + 20, h * tol * 2);
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - 16, ty); ctx.lineTo(x + w + 16, ty); ctx.stroke();
    ctx.setLineDash([]);
    rr(ctx, x, y, w, h, 14);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = INK;
    ctx.stroke();
    // 주전자 줄기
    if (pouring && state === 'pour') { ctx.fillStyle = '#6B3E26'; ctx.fillRect(W / 2 - 4, y - 40, 8, h - fh + 40); }
    hearts(ctx, life);
    label(ctx, `${score}`, W / 2, H * 0.12, 40);
    label(ctx, state === 'ready' ? '꾹 눌러서 따르기' : state === 'pour' ? '선에 맞으면 손 떼기' : '', W / 2, H * 0.93, 17, '#6B6B60');
    drawFloats(ctx, floats, dt);
  }
  function press(on) {
    if (life <= 0) return;
    if (on && state === 'ready') { state = 'pour'; pouring = true; }
    else if (!on && state === 'pour' && pouring) { pouring = false; judge(); }
  }
  return {
    reset, update, draw,
    runBest: () => score,
    down: () => press(true),
    up: () => press(false),
    key: (k, down, rep) => { if ((k === ' ' || k === 'Enter') && !rep) press(down); },
    debug: () => ({ level, target, tol, state, score, life }),
  };
}

/* =================== 랭킹 게임 F. 도토리 피하기 =================== */
// 관악산 도토리가 떨어진다. 좌우로 움직여 피하기. 피한 개수 = 기록. 하트 3
function makeAcorn(api) {
  let W, H, px, tx, items, dodged, life, inv, floats, spawnT, t, keys;
  function reset() {
    ({ W, H } = api);
    px = tx = W / 2;
    items = [];
    dodged = 0;
    life = 3;
    inv = 0;
    floats = [];
    spawnT = 0.5;
    t = 0;
    keys = { l: false, r: false };
    api.score('0개');
  }
  const PR = () => Math.max(18, Math.min(W, H) * 0.05);
  function update(dt) {
    if (life <= 0) return;
    t += dt;
    if (keys.l) tx -= W * 1.3 * dt;
    if (keys.r) tx += W * 1.3 * dt;
    tx = clamp(tx, PR(), W - PR());
    px += (tx - px) * Math.min(1, dt * 16);
    spawnT -= dt;
    if (spawnT <= 0) {
      const n = 1 + (Math.random() < Math.min(0.6, dodged * 0.012) ? 1 : 0);
      for (let i = 0; i < n; i++) items.push({ x: rand(16, W - 16), y: -20, vy: H * (0.38 + Math.min(0.9, dodged * 0.012)) * rand(0.85, 1.2), r: rand(11, 15), rot: rand(0, 6) });
      spawnT = Math.max(0.16, 0.62 - dodged * 0.006) * rand(0.7, 1.2);
    }
    const py = H - 70;
    inv = Math.max(0, inv - dt);
    for (const it of items) { it.y += it.vy * dt; it.rot += dt * 3; }
    for (const it of items) {
      if (!it.done && inv <= 0 && Math.hypot(it.x - px, it.y - py) < it.r + PR() * 0.78) {
        it.done = true; it.y = H + 99;
        life--; inv = 1; api.buzz(60); floatText(floats, '콩', px, py - 40, MOUTH);
        if (life <= 0) { setTimeout(() => api.end(false), 600); return; }
      }
    }
    for (const it of items) if (!it.done && it.y > H + 20) { it.done = true; dodged++; api.score(`${dodged}개`); if (dodged % 25 === 0) floatText(floats, `${dodged}개`, W / 2, H * 0.3); }
    items = items.filter((it) => !it.done);
  }
  function acorn(ctx, it) {
    ctx.save(); ctx.translate(it.x, it.y); ctx.rotate(Math.sin(it.rot) * 0.4);
    ctx.beginPath(); ctx.ellipse(0, 3, it.r * 0.8, it.r, 0, 0, Math.PI * 2); outline(ctx, '#B5763A', 2.4);
    rr(ctx, -it.r, -it.r * 0.75, it.r * 2, it.r * 0.8, it.r * 0.4); outline(ctx, '#7A4B22', 2.4);
    ctx.restore();
  }
  function draw(ctx, dt) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#EAF6E4'); g.addColorStop(1, '#FFF4C2');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#7CB66A'; ctx.fillRect(0, H - 40, W, 40);
    for (const it of items) acorn(ctx, it);
    ctx.globalAlpha = inv > 0 && Math.floor(inv * 10) % 2 ? 0.4 : 1;
    face(ctx, px, H - 70, PR(), { hurt: inv > 0.6 });
    ctx.globalAlpha = 1;
    hearts(ctx, life);
    label(ctx, `${dodged}`, W / 2, 40, 36);
    drawFloats(ctx, floats, dt);
  }
  return {
    reset, update, draw,
    runBest: () => dodged,
    down: (x) => { tx = x; },
    move: (x, y, pressed) => { if (pressed || api.mouse) tx = x; },
    nudge: (dir) => { tx += dir * W * 0.18; },
    key: (k, down) => { if (k === 'ArrowLeft' || k === 'a') keys.l = down; if (k === 'ArrowRight' || k === 'd') keys.r = down; },
    debug: () => ({ px, items: items.map((i) => ({ x: i.x, y: i.y })), dodged, life, H, W }),
  };
}

/* =================== 랭킹 게임 G. 번호표 순서대로 =================== */
// 흩어진 번호를 1부터 차례로 탭. 다 누르면 다음 단계(번호 +1). 틀리거나 시간이 끝나면 하트 -1
function makeNumbers(api) {
  let W, H, n, dots, next, left, limit, stage, life, floats, flash;
  function layout() {
    const r = Math.max(20, Math.min(30, Math.min(W, H) / 13));
    dots = [];
    let tries = 0;
    while (dots.length < n && tries < 4000) {
      tries++;
      const d = { x: rand(r + 8, W - r - 8), y: rand(90 + r, H - r - 20), r, v: dots.length + 1, hit: false };
      if (dots.every((o) => Math.hypot(o.x - d.x, o.y - d.y) > r * 2.3)) dots.push(d);
    }
    next = 1;
    limit = Math.max(2.4, 2.2 + n * 0.62 - stage * 0.05);
    left = limit;
  }
  function reset() {
    ({ W, H } = api);
    stage = 0; n = 4; life = 3; floats = []; flash = 0;
    layout();
    api.score('0단계');
  }
  function fail(text) {
    life--; flash = 0.3; api.buzz(50);
    floatText(floats, text, W / 2, H * 0.45, MOUTH);
    if (life <= 0) { setTimeout(() => api.end(false), 600); return; }
    layout();
  }
  function tap(x, y) {
    if (life <= 0) return;
    const d = dots.find((o) => !o.hit && Math.hypot(o.x - x, o.y - y) < o.r * 1.2);
    if (!d) return;
    if (d.v !== next) { fail('순서 틀림'); return; }
    d.hit = true; next++; api.buzz(5);
    if (next > n) {
      stage++; api.score(`${stage}단계`);
      floatText(floats, `${stage}단계`, W / 2, H * 0.45, '#2E9E5B');
      n = Math.min(16, n + 1);
      layout();
    }
  }
  function update(dt) {
    if (life <= 0) return;
    flash = Math.max(0, flash - dt);
    left -= dt;
    if (left <= 0) fail('시간 끝');
  }
  function draw(ctx, dt) {
    ctx.fillStyle = flash ? '#FFE1DC' : '#FFFDF0';
    ctx.fillRect(0, 0, W, H);
    const bw = Math.min(W - 40, 320);
    rr(ctx, (W - bw) / 2, 58, bw, 12, 6); outline(ctx, WHITE, 2.4);
    rr(ctx, (W - bw) / 2 + 2, 60, Math.max(0, (bw - 4) * (left / limit)), 8, 4);
    ctx.fillStyle = left / limit < 0.3 ? MOUTH : '#2E9E5B'; ctx.fill();
    for (const d of dots) {
      ctx.globalAlpha = d.hit ? 0.25 : 1;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      outline(ctx, d.v === next ? SUN : WHITE, 3);
      label(ctx, String(d.v), d.x, d.y + 1, d.r * 0.95);
      ctx.globalAlpha = 1;
    }
    hearts(ctx, life);
    label(ctx, `${stage}단계`, W / 2, 34, 24);
    drawFloats(ctx, floats, dt);
  }
  return {
    reset, update, draw,
    runBest: () => stage,
    down: tap,
    debug: () => ({ stage, life, next, dots: dots.map((d) => ({ x: d.x, y: d.y, v: d.v, hit: d.hit })) }),
  };
}

/* =================== 랭킹 게임 H. 굿모닝 색깔 맞히기 =================== */
// 글자 말고 '글자 색'을 고르기. 시간이 점점 줄어든다. 틀리거나 시간 끝이면 하트 -1
function makeStroop(api) {
  const COLS = [['노랑', '#E8C400'], ['빨강', '#E5483B'], ['파랑', '#2F6FDB'], ['초록', '#2E9E5B']];
  let W, H, word, ink, left, limit, score, life, floats, btns, flash;
  function nextQ() {
    word = Math.floor(Math.random() * 4);
    do { ink = Math.floor(Math.random() * 4); } while (ink === word && Math.random() < 0.85);
    limit = Math.max(0.85, 2.6 - score * 0.045);
    left = limit;
  }
  function reset() {
    ({ W, H } = api);
    score = 0; life = 3; floats = []; flash = 0;
    const bw = (W - 50) / 2;
    const bh = Math.min(70, H * 0.1);
    btns = COLS.map((c, i) => ({ i, x: 18 + (i % 2) * (bw + 14), y: H - 2 * bh - 40 + Math.floor(i / 2) * (bh + 12), w: bw, h: bh }));
    nextQ();
    api.score('0개');
  }
  function answer(i) {
    if (life <= 0) return;
    if (i === ink) { score++; api.score(`${score}개`); api.buzz(5); floatText(floats, '정답', W / 2, H * 0.24, '#2E9E5B'); nextQ(); }
    else miss('땡');
  }
  function miss(text) {
    life--; flash = 0.3; api.buzz(50); floatText(floats, text, W / 2, H * 0.24, MOUTH);
    if (life <= 0) { setTimeout(() => api.end(false), 600); return; }
    nextQ();
  }
  function update(dt) {
    if (life <= 0) return;
    flash = Math.max(0, flash - dt);
    left -= dt;
    if (left <= 0) miss('시간 끝');
  }
  function draw(ctx, dt) {
    ctx.fillStyle = flash ? '#FFE1DC' : '#FFFDF0';
    ctx.fillRect(0, 0, W, H);
    const bw = Math.min(W - 40, 320);
    rr(ctx, (W - bw) / 2, 58, bw, 12, 6); outline(ctx, WHITE, 2.4);
    rr(ctx, (W - bw) / 2 + 2, 60, Math.max(0, (bw - 4) * (left / limit)), 8, 4);
    ctx.fillStyle = left / limit < 0.3 ? MOUTH : '#2E9E5B'; ctx.fill();
    label(ctx, '글자 색은?', W / 2, H * 0.17, 18, '#6B6B60');
    ctx.font = `900 ${Math.min(96, W * 0.24)}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = COLS[ink][1];
    ctx.fillText(COLS[word][0], W / 2, H * 0.36);
    for (const b of btns) {
      rr(ctx, b.x, b.y, b.w, b.h, 16); outline(ctx, WHITE, 3);
      ctx.beginPath(); ctx.arc(b.x + 26, b.y + b.h / 2, 11, 0, Math.PI * 2); outline(ctx, COLS[b.i][1], 2.4);
      label(ctx, COLS[b.i][0], b.x + b.w / 2 + 12, b.y + b.h / 2, 20);
    }
    hearts(ctx, life);
    label(ctx, `${score}`, W / 2, 34, 26);
    drawFloats(ctx, floats, dt);
  }
  return {
    reset, update, draw,
    runBest: () => score,
    down: (x, y) => { const b = btns.find((o) => x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h); if (b) answer(b.i); },
    key: (k, down, rep) => { if (down && !rep && /^[1-4]$/.test(k)) answer(Number(k) - 1); },
    debug: () => ({ ink, word, score, life, btns: btns.map((b) => [b.x + b.w / 2, b.y + b.h / 2]) }),
  };
}

/* =================== 랭킹 게임 I. 줄넘기 =================== */
// 줄이 발밑을 지날 때 공중에 있어야 한다. 탭하면 점프. 줄은 점점 빨라진다. 한 번 걸리면 끝
function makeRope(api) {
  let W, H, phase, period, jumpT, air, score, floats, dead, groundY, cx;
  function reset() {
    ({ W, H } = api);
    groundY = H * 0.72;
    cx = W / 2;
    phase = Math.PI * 0.2;
    period = 1.35;
    jumpT = 0;
    air = 0;
    score = 0;
    floats = [];
    dead = false;
    api.score('0번');
  }
  const AIR = () => Math.min(0.5, period * 0.62);
  function jump() { if (!dead && jumpT <= 0) { jumpT = AIR(); api.buzz(4); } }
  function update(dt) {
    if (dead) return;
    const prev = phase;
    phase += (Math.PI * 2 / period) * dt;
    if (jumpT > 0) { jumpT -= dt; const p = 1 - Math.max(0, jumpT) / AIR(); air = Math.sin(Math.PI * p); } else air = 0;
    // 줄이 바닥(π)을 지나는 순간
    const k1 = Math.floor((prev - Math.PI) / (Math.PI * 2));
    const k2 = Math.floor((phase - Math.PI) / (Math.PI * 2));
    if (k2 > k1) {
      if (air > 0.18) {
        score++; api.score(`${score}번`);
        if (score % 10 === 0) floatText(floats, `${score}번`, W / 2, H * 0.28);
        period = Math.max(0.5, period * 0.982);
      } else {
        dead = true; api.buzz(80); floatText(floats, '걸림', cx, groundY - 90, MOUTH);
        setTimeout(() => api.end(false), 700);
      }
    }
  }
  function draw(ctx, dt) {
    ctx.fillStyle = '#FFF7D6'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#7CB66A'; ctx.fillRect(0, groundY + 26, W, H - groundY - 26);
    const hx = Math.min(W * 0.42, 170);
    const top = groundY - 150;
    const ry = groundY + 20 - (Math.cos(phase - Math.PI) * 0.5 + 0.5) * 0 ;
    // 줄: 두 손잡이를 잇는 곡선, 위상에 따라 위아래로
    const depth = Math.cos(phase); // 1 위, -1 아래
    const midY = (top + groundY + 22) / 2 - depth * ((groundY + 22 - top) / 2);
    const front = Math.sin(phase) > 0;
    const drawRope = () => { ctx.beginPath(); ctx.moveTo(cx - hx, top + 60); ctx.quadraticCurveTo(cx, midY * 2 - (top + 60), cx + hx, top + 60); ctx.lineWidth = 4; ctx.strokeStyle = '#E5483B'; ctx.stroke(); };
    if (!front) drawRope();
    face(ctx, cx, groundY - 8 - air * 70, 30, { hurt: dead });
    if (front) drawRope();
    for (const sx of [-1, 1]) { rr(ctx, cx + sx * hx - 8, top + 52, 16, 26, 6); outline(ctx, SUN, 2.4); }
    label(ctx, `${score}`, W / 2, H * 0.14, 44);
    label(ctx, '줄이 발밑에 오면 탭', W / 2, H * 0.93, 16, '#6B6B60');
    drawFloats(ctx, floats, dt);
    void ry;
  }
  return {
    reset, update, draw,
    runBest: () => score,
    down: () => jump(),
    key: (k, down, rep) => { if (down && !rep && (k === ' ' || k === 'ArrowUp' || k === 'Enter')) jump(); },
    debug: () => ({ phase: phase % (Math.PI * 2), period, air, jumpT, score, dead, AIR: AIR() }),
  };
}

/* =================== 랭킹 게임 J. 리프팅 =================== */
// 떨어지는 공을 탭해서 띄운다. 바닥에 닿으면 끝. 띄울수록 빨라진다
function makeLift(api) {
  let W, H, ball, score, floats, dead, groundY, started;
  function reset() {
    ({ W, H } = api);
    groundY = H - 50;
    ball = { x: W / 2, y: H * 0.3, vx: 0, vy: 0, r: Math.max(22, Math.min(W, H) * 0.065), rot: 0 };
    score = 0; floats = []; dead = false; started = false;
    api.score('0번');
  }
  const G = () => H * (1.35 + Math.min(1.1, score * 0.02));
  function kick(x, y) {
    if (dead) return;
    const d = Math.hypot(x - ball.x, y - ball.y);
    if (d > ball.r * 1.9) return;
    started = true;
    ball.vy = -Math.sqrt(2 * G() * H * 0.42) * rand(0.95, 1.05);
    ball.vx = clamp((ball.x - x) * 5, -W * 0.5, W * 0.5) + rand(-W * 0.12, W * 0.12);
    score++; api.score(`${score}번`); api.buzz(6);
    if (score % 10 === 0) floatText(floats, `${score}번`, W / 2, H * 0.25);
  }
  function update(dt) {
    if (dead || !started) return;
    ball.vy += G() * dt;
    ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.rot += ball.vx * dt * 0.02;
    if (ball.x < ball.r) { ball.x = ball.r; ball.vx = Math.abs(ball.vx) * 0.8; }
    if (ball.x > W - ball.r) { ball.x = W - ball.r; ball.vx = -Math.abs(ball.vx) * 0.8; }
    if (ball.y < ball.r) { ball.y = ball.r; ball.vy = Math.abs(ball.vy) * 0.3; }
    if (ball.y + ball.r >= groundY) { ball.y = groundY - ball.r; dead = true; api.buzz(80); floatText(floats, '툭', ball.x, groundY - 70, MOUTH); setTimeout(() => api.end(false), 700); }
  }
  function draw(ctx, dt) {
    ctx.fillStyle = '#EAF6FF'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#7CB66A'; ctx.fillRect(0, groundY, W, H - groundY);
    ctx.fillStyle = INK; ctx.fillRect(0, groundY, W, 3);
    ctx.save(); ctx.translate(ball.x, ball.y); ctx.rotate(ball.rot);
    ctx.beginPath(); ctx.arc(0, 0, ball.r, 0, Math.PI * 2); outline(ctx, WHITE, 3);
    ctx.beginPath();
    for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5 - Math.PI / 2; ctx.lineTo(Math.cos(a) * ball.r * 0.38, Math.sin(a) * ball.r * 0.38); }
    ctx.closePath(); ctx.fillStyle = INK; ctx.fill();
    ctx.restore();
    label(ctx, `${score}`, W / 2, H * 0.12, 44);
    if (!started) label(ctx, '공을 탭해서 시작', W / 2, H * 0.6, 20);
    drawFloats(ctx, floats, dt);
  }
  return {
    reset, update, draw,
    runBest: () => score,
    down: kick,
    key: (k, down, rep) => { if (down && !rep && k === ' ') kick(ball.x, ball.y + ball.r * 0.5); },
    debug: () => ({ ball: { x: ball.x, y: ball.y, vy: ball.vy, r: ball.r }, score, dead, H, groundY }),
  };
}

/* =================== 랭킹 게임 K. 김밥 꼬리잡기 =================== */
// 칸을 따라 움직이는 꼬리. 김밥을 먹으면 길어지고 빨라진다. 벽이나 꼬리에 닿으면 끝
function makeSnake(api) {
  let W, H, cols, rows, cell, ox, oy, body, dir, nextDir, food, eaten, stepT, floats, dead, swipe;
  function place() {
    do { food = { x: Math.floor(Math.random() * cols), y: Math.floor(Math.random() * rows) }; } while (body.some((b) => b.x === food.x && b.y === food.y));
  }
  function reset() {
    ({ W, H } = api);
    cols = 13;
    cell = Math.floor(Math.min((W - 20) / cols, (H - 110) / 17));
    rows = Math.floor((H - 110) / cell);
    ox = (W - cols * cell) / 2;
    oy = 70;
    body = [{ x: 4, y: Math.floor(rows / 2) }, { x: 3, y: Math.floor(rows / 2) }, { x: 2, y: Math.floor(rows / 2) }];
    dir = { x: 1, y: 0 }; nextDir = dir;
    eaten = 0; stepT = 0; floats = []; dead = false; swipe = null;
    place();
    api.score('0개');
  }
  const interval = () => Math.max(0.065, 0.2 - eaten * 0.004);
  function turn(d) { if (d.x === -dir.x && d.y === -dir.y) return; nextDir = d; }
  function update(dt) {
    if (dead) return;
    stepT -= dt;
    if (stepT > 0) return;
    stepT = interval();
    dir = nextDir;
    const head = { x: body[0].x + dir.x, y: body[0].y + dir.y };
    if (head.x < 0 || head.y < 0 || head.x >= cols || head.y >= rows || body.some((b, i) => i < body.length - 1 && b.x === head.x && b.y === head.y)) {
      dead = true; api.buzz(80); floatText(floats, '쿵', W / 2, H * 0.4, MOUTH); setTimeout(() => api.end(false), 700); return;
    }
    body.unshift(head);
    if (head.x === food.x && head.y === food.y) { eaten++; api.score(`${eaten}개`); api.buzz(5); if (eaten % 10 === 0) floatText(floats, `${eaten}개`, W / 2, H * 0.3); place(); }
    else body.pop();
  }
  function draw(ctx, dt) {
    ctx.fillStyle = '#FFFDF0'; ctx.fillRect(0, 0, W, H);
    rr(ctx, ox - 3, oy - 3, cols * cell + 6, rows * cell + 6, 10); outline(ctx, '#EEF6E8', 3);
    // 김밥
    const fx = ox + food.x * cell + cell / 2, fy = oy + food.y * cell + cell / 2;
    ctx.beginPath(); ctx.arc(fx, fy, cell * 0.42, 0, Math.PI * 2); outline(ctx, '#1F2A1F', 2);
    ctx.beginPath(); ctx.arc(fx, fy, cell * 0.28, 0, Math.PI * 2); ctx.fillStyle = WHITE; ctx.fill();
    ctx.beginPath(); ctx.arc(fx, fy, cell * 0.1, 0, Math.PI * 2); ctx.fillStyle = MOUTH; ctx.fill();
    body.forEach((b, i) => {
      rr(ctx, ox + b.x * cell + 2, oy + b.y * cell + 2, cell - 4, cell - 4, 6);
      outline(ctx, i === 0 ? SUN : '#FFF09A', 2);
    });
    label(ctx, `${eaten}개`, W / 2, 36, 26);
    drawFloats(ctx, floats, dt);
  }
  const DIRS = { ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 }, ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, w: { x: 0, y: -1 }, s: { x: 0, y: 1 }, a: { x: -1, y: 0 }, d: { x: 1, y: 0 } };
  return {
    reset, update, draw,
    runBest: () => eaten,
    down: (x, y) => { swipe = { x, y }; },
    up: (x, y) => {
      if (!swipe) return;
      const dx = x - swipe.x, dy = y - swipe.y;
      swipe = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) {
        // 짧게 탭: 머리 기준 탭한 쪽으로 꺾기
        const hx = ox + body[0].x * cell + cell / 2, hy = oy + body[0].y * cell + cell / 2;
        if (dir.x !== 0) turn({ x: 0, y: y < hy ? -1 : 1 }); else turn({ x: x < hx ? -1 : 1, y: 0 });
        return;
      }
      if (Math.abs(dx) > Math.abs(dy)) turn({ x: dx > 0 ? 1 : -1, y: 0 }); else turn({ x: 0, y: dy > 0 ? 1 : -1 });
    },
    nudge: (d) => { turn(d < 0 ? { x: dir.y, y: -dir.x } : { x: -dir.y, y: dir.x }); },
    key: (k, down, rep) => { if (down && !rep && DIRS[k]) turn(DIRS[k]); },
    debug: () => ({ head: body[0], dir, food, eaten, dead, cols, rows, len: body.length, body: body.map((b) => [b.x, b.y]) }),
  };
}

/* =================== 랭킹 게임 L. 잔디밭 다리 놓기 =================== */
// 꾹 누르면 막대가 자라고, 떼면 넘어져 다리가 된다. 다음 발판에 닿으면 건너기. 모자라거나 넘치면 끝
function makeBridge(api) {
  let W, H, plats, cur, stick, state, angle, walkX, camX, score, floats, baseY, fallY;
  function addPlat(fromX) {
    const gap = rand(W * 0.12, W * (0.3 + Math.min(0.18, score * 0.006)));
    const w = Math.max(W * 0.06, rand(W * 0.1, W * 0.22) - score * W * 0.002);
    plats.push({ x: fromX + gap, w });
  }
  function reset() {
    ({ W, H } = api);
    baseY = H * 0.68;
    score = 0;
    plats = [{ x: 0, w: W * 0.2 }];
    addPlat(W * 0.2); addPlat(plats[1].x + plats[1].w);
    cur = 0; stick = 0; state = 'idle'; angle = 0; walkX = W * 0.2 - 16; camX = 0; floats = []; fallY = 0;
    api.score('0칸');
  }
  function update(dt) {
    const p = plats[cur], q = plats[cur + 1];
    const edge = p.x + p.w;
    if (state === 'grow') stick = Math.min(H * 1.2, stick + H * 0.55 * dt);
    else if (state === 'fall') {
      angle = Math.min(Math.PI / 2, angle + dt * 6);
      if (angle >= Math.PI / 2) {
        const end = edge + stick;
        state = end >= q.x && end <= q.x + q.w ? 'walk' : 'walkfail';
      }
    } else if (state === 'walk' || state === 'walkfail') {
      const target = state === 'walk' ? q.x + q.w - 16 : edge + stick + 6;
      walkX = Math.min(target, walkX + W * 0.7 * dt);
      if (walkX >= target) {
        if (state === 'walk') {
          score++; api.score(`${score}칸`); api.buzz(6);
          const perfect = Math.abs(edge + stick - (q.x + q.w / 2)) < q.w * 0.15;
          if (perfect) floatText(floats, '딱 가운데', W / 2, H * 0.3, '#B8860B');
          cur++; stick = 0; angle = 0; state = 'idle';
          addPlat(plats[plats.length - 1].x + plats[plats.length - 1].w);
        } else { state = 'drop'; api.buzz(80); floatText(floats, '풍덩', W / 2, H * 0.35, MOUTH); setTimeout(() => api.end(false), 800); }
      }
    } else if (state === 'drop') fallY += H * 1.6 * dt;
    const want = plats[cur].x + plats[cur].w - W * 0.22;
    camX += (want - camX) * Math.min(1, dt * 6);
  }
  function draw(ctx, dt) {
    ctx.fillStyle = '#FFF7D6'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#9FD2F0'; ctx.fillRect(0, baseY + 40, W, H);
    ctx.save(); ctx.translate(-camX, 0);
    for (const p of plats) { rr(ctx, p.x, baseY, p.w, H - baseY + 10, 4); outline(ctx, '#7CB66A', 3); ctx.fillStyle = SUN; ctx.fillRect(p.x + p.w / 2 - 4, baseY + 2, 8, 4); }
    const p = plats[cur];
    const edge = p.x + p.w;
    ctx.save(); ctx.translate(edge, baseY); ctx.rotate(angle);
    ctx.fillStyle = '#6B3E26'; ctx.fillRect(-3, -stick, 6, stick);
    ctx.restore();
    face(ctx, walkX, baseY - 18 + fallY, 18, { hurt: state === 'drop' });
    ctx.restore();
    label(ctx, `${score}`, W / 2, H * 0.14, 44);
    if (state === 'idle') label(ctx, '꾹 눌러 막대 늘이기', W / 2, H * 0.92, 16, '#6B6B60');
    drawFloats(ctx, floats, dt);
  }
  function press(on) {
    if (on && state === 'idle') state = 'grow';
    else if (!on && state === 'grow') state = 'fall';
  }
  return {
    reset, update, draw,
    runBest: () => score,
    down: () => press(true),
    up: () => press(false),
    key: (k, down, rep) => { if ((k === ' ' || k === 'Enter') && !rep) press(down); },
    debug: () => ({ state, stick, need: plats[cur + 1] ? [plats[cur + 1].x - (plats[cur].x + plats[cur].w), plats[cur + 1].x + plats[cur + 1].w - (plats[cur].x + plats[cur].w)] : null, score }),
  };
}

/* =================== 랭킹 게임 M. 빙글빙글 =================== */
// 원 위를 도는 얼굴. 탭하면 반대로 돈다. 햇님은 먹고 알람시계는 피하기. 먹은 햇님 = 기록
function makeOrbit(api) {
  let W, H, cx, cy, R, a, dir, sp, items, score, floats, dead, spawnT;
  function reset() {
    ({ W, H } = api);
    cx = W / 2; cy = H * 0.52; R = Math.min(W, H) * 0.3;
    a = -Math.PI / 2; dir = 1; sp = 1.7;
    items = []; score = 0; floats = []; dead = false; spawnT = 0.3;
    addSun();
    api.score('0개');
  }
  const angDist = (x, y) => Math.abs(Math.atan2(Math.sin(x - y), Math.cos(x - y)));
  function freeAngle(minGap) { let t, k = 0; do { t = rand(0, Math.PI * 2); k++; } while (k < 30 && (angDist(t, a) < minGap || items.some((i) => angDist(t, i.a) < 0.35))); return t; }
  function addSun() { items.push({ kind: 'sun', a: freeAngle(1.2), born: 0 }); }
  function addClock() { items.push({ kind: 'clock', a: freeAngle(1.0), born: 0, life: rand(3, 6) }); }
  function update(dt) {
    if (dead) return;
    a += dir * sp * dt;
    spawnT -= dt;
    if (spawnT <= 0) { if (items.filter((i) => i.kind === 'clock').length < 2 + Math.floor(score / 6)) addClock(); spawnT = Math.max(0.8, 2.2 - score * 0.05); }
    for (const it of items) { it.born += dt; if (it.kind === 'clock') it.life -= dt; }
    items = items.filter((i) => i.kind === 'sun' || i.life > 0);
    for (const it of items) {
      if (it.born < 0.5) continue; // 나타나는 중엔 안 닿음
      if (angDist(it.a, a) < 0.16) {
        if (it.kind === 'sun') { items = items.filter((x) => x !== it); score++; api.score(`${score}개`); api.buzz(6); sp = Math.min(4.2, sp + 0.07); addSun(); if (score % 10 === 0) floatText(floats, `${score}개`, cx, cy); }
        else { dead = true; api.buzz(80); floatText(floats, '따르릉', cx, cy, MOUTH); setTimeout(() => api.end(false), 700); return; }
      }
    }
  }
  function draw(ctx, dt) {
    ctx.fillStyle = '#FFFDF0'; ctx.fillRect(0, 0, W, H);
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.lineWidth = 10; ctx.strokeStyle = '#F2EEE2'; ctx.stroke();
    ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
    for (const it of items) {
      const x = cx + Math.cos(it.a) * R, y = cy + Math.sin(it.a) * R;
      const s = Math.min(1, it.born / 0.5);
      ctx.globalAlpha = 0.35 + 0.65 * s;
      if (it.kind === 'sun') { ctx.beginPath(); ctx.arc(x, y, 12 * s + 2, 0, Math.PI * 2); outline(ctx, SUN, 2.4); }
      else { ctx.beginPath(); ctx.arc(x, y, 13 * s + 2, 0, Math.PI * 2); outline(ctx, MOUTH, 2.4); ctx.beginPath(); ctx.arc(x, y, 7 * s, 0, Math.PI * 2); ctx.fillStyle = WHITE; ctx.fill(); }
      ctx.globalAlpha = 1;
    }
    face(ctx, cx + Math.cos(a) * R, cy + Math.sin(a) * R, 18, { hurt: dead });
    label(ctx, `${score}`, cx, cy, 44);
    label(ctx, '탭하면 반대로', W / 2, H * 0.92, 16, '#6B6B60');
    drawFloats(ctx, floats, dt);
  }
  return {
    reset, update, draw,
    runBest: () => score,
    down: () => { if (!dead) { dir = -dir; api.buzz(3); } },
    key: (k, down, rep) => { if (down && !rep && (k === ' ' || k === 'Enter')) { if (!dead) dir = -dir; } },
    debug: () => ({ a, dir, sp, items: items.map((i) => ({ kind: i.kind, a: i.a, born: i.born })), score, dead }),
  };
}

/* =================== 랭킹 게임 N. 굿모닝 게임 =================== */
// 숫자가 달린 굿모닝 얼굴들. 드래그로 네모를 그려 안의 숫자 합이 딱 10이면 사라진다.
// 2분 동안 지운 얼굴 수 = 기록. 더 묶을 게 없으면 새 판이 깔린다 (판 크기는 기기와 상관없이 같음)
function makeMorning(api) {
  const COLS = 8, ROWS = 12, TIME = 120;
  let W, H, cell, ox, oy, grid, sel, left, score, floats, pops, over, boards, hints, endAt;
  function layout() {
    cell = Math.floor(Math.min((W - 16) / COLS, (H - 92) / ROWS));
    ox = (W - cell * COLS) / 2;
    oy = 78 + (H - 92 - cell * ROWS) / 2;
  }
  function hasMove() {
    const P = Array.from({ length: ROWS + 1 }, () => new Array(COLS + 1).fill(0));
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) P[r + 1][c + 1] = grid[r][c] + P[r][c + 1] + P[r + 1][c] - P[r][c];
    for (let r0 = 0; r0 < ROWS; r0++) for (let r1 = r0; r1 < ROWS; r1++) for (let c0 = 0; c0 < COLS; c0++) for (let c1 = c0; c1 < COLS; c1++) {
      const s = P[r1 + 1][c1 + 1] - P[r0][c1 + 1] - P[r1 + 1][c0] + P[r0][c0];
      if (s === 10) return true;
      if (s > 10) break;
    }
    return false;
  }
  function fill() {
    do grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => 1 + Math.floor(Math.random() * 9)));
    while (!hasMove());
  }
  function reset() {
    ({ W, H } = api);
    layout();
    fill();
    sel = null; left = TIME; score = 0; floats = []; pops = []; over = false; boards = 1; hints = []; endAt = 0;
    api.score('0개');
  }
  const cellAt = (x, y) => [clamp(Math.floor((x - ox) / cell), 0, COLS - 1), clamp(Math.floor((y - oy) / cell), 0, ROWS - 1)];
  function box() {
    if (!sel) return null;
    const c0 = Math.min(sel.a[0], sel.b[0]), c1 = Math.max(sel.a[0], sel.b[0]), r0 = Math.min(sel.a[1], sel.b[1]), r1 = Math.max(sel.a[1], sel.b[1]);
    let sum = 0, n = 0;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (grid[r][c]) { sum += grid[r][c]; n++; }
    return { c0, c1, r0, r1, sum, n };
  }
  function release() {
    const b = box();
    sel = null;
    if (!b || over || b.sum !== 10) return;
    for (let r = b.r0; r <= b.r1; r++) for (let c = b.c0; c <= b.c1; c++) if (grid[r][c]) { pops.push({ x: ox + (c + 0.5) * cell, y: oy + (r + 0.5) * cell, v: grid[r][c], t: 0 }); grid[r][c] = 0; }
    score += b.n;
    api.score(`${score}개`);
    api.buzz(8);
    floatText(floats, `+${b.n}`, ox + ((b.c0 + b.c1 + 1) / 2) * cell, oy + b.r0 * cell, '#2E9E5B');
    if (!hasMove()) { fill(); boards++; floatText(floats, '새 판!', W / 2, H / 2, '#B8860B'); }
  }
  function update() {
    if (over) return;
    // 실제 시계 기준: 다른 앱·탭으로 나가 있는 동안에도 시간이 흐름 (판을 멈춰 두고 따로 계산하는 꼼수 방지)
    if (!endAt) endAt = performance.now() + TIME * 1000;
    left = Math.max(0, (endAt - performance.now()) / 1000);
    if (left <= 0) {
      left = 0; over = true; sel = null; api.buzz(60);
      hints = findHints();
      setTimeout(() => api.end(false), hints.length ? 2600 : 300); // 남아 있던 묶음을 잠깐 보여 주고 끝 화면
    }
  }
  // 시간이 끝났을 때 판에 남아 있던 '합 10' 묶음: 작은 것부터, 서로 안 겹치게 최대 3개
  function findHints() {
    const all = [];
    for (let r0 = 0; r0 < ROWS; r0++) for (let c0 = 0; c0 < COLS; c0++) for (let r1 = r0; r1 < ROWS; r1++) {
      let sum = 0;
      for (let c1 = c0; c1 < COLS; c1++) {
        for (let r = r0; r <= r1; r++) sum += grid[r][c1];
        if (sum > 10) break;
        if (sum === 10) all.push({ r0, r1, c0, c1, area: (r1 - r0 + 1) * (c1 - c0 + 1) });
      }
    }
    all.sort((a, b) => a.area - b.area || a.r0 - b.r0 || a.c0 - b.c0);
    const pick = [];
    for (const h of all) {
      if (pick.length >= 3) break;
      if (pick.some((q) => !(h.c1 < q.c0 || h.c0 > q.c1 || h.r1 < q.r0 || h.r0 > q.r1))) continue;
      const vals = [];
      for (let r = h.r0; r <= h.r1; r++) for (let c = h.c0; c <= h.c1; c++) if (grid[r][c]) vals.push(grid[r][c]);
      pick.push({ ...h, vals });
    }
    return pick;
  }
  function tface(ctx, x, y, r, v, hot) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    outline(ctx, hot ? WHITE : SUN, Math.max(1.6, r * 0.1));
    ctx.lineWidth = Math.max(1.4, r * 0.09); ctx.lineCap = 'round'; ctx.strokeStyle = INK;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(x + s * r * 0.4, y - r * 0.28, r * 0.17, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
    ctx.font = `900 ${Math.round(r * 0.95)}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = MOUTH;
    ctx.fillText(String(v), x, y + r * 0.3);
  }
  function draw(ctx, dt) {
    if (api.W !== W || api.H !== H) { ({ W, H } = api); layout(); }
    ctx.fillStyle = '#FFFDF0'; ctx.fillRect(0, 0, W, H);
    const bw = Math.min(W - 40, 320);
    rr(ctx, (W - bw) / 2, 58, bw, 12, 6); outline(ctx, WHITE, 2.4);
    rr(ctx, (W - bw) / 2 + 2, 60, Math.max(0, (bw - 4) * (left / TIME)), 8, 4);
    ctx.fillStyle = left < 20 ? MOUTH : '#2E9E5B'; ctx.fill();
    label(ctx, `${score}개`, W / 2, 30, 24);
    label(ctx, `${Math.ceil(left)}초`, W - 18, 30, 15, left < 20 ? MOUTH : '#6B6B60', 'right');
    const b = box();
    const fr = cell * 0.44;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const v = grid[r][c];
      if (!v) continue;
      const hot = (b && c >= b.c0 && c <= b.c1 && r >= b.r0 && r <= b.r1) || hints.some((q) => c >= q.c0 && c <= q.c1 && r >= q.r0 && r <= q.r1);
      tface(ctx, ox + (c + 0.5) * cell, oy + (r + 0.5) * cell, fr, v, hot);
    }
    for (const p of pops) {
      p.t += dt;
      ctx.globalAlpha = clamp(1 - p.t / 0.35, 0, 1);
      tface(ctx, p.x, p.y - p.t * 60, fr * (1 + p.t * 1.2), p.v, false);
      ctx.globalAlpha = 1;
    }
    pops = pops.filter((p) => p.t < 0.35);
    if (b) {
      const ok = b.sum === 10;
      rr(ctx, ox + b.c0 * cell + 1, oy + b.r0 * cell + 1, (b.c1 - b.c0 + 1) * cell - 2, (b.r1 - b.r0 + 1) * cell - 2, 8);
      ctx.fillStyle = ok ? 'rgba(46,158,91,.22)' : 'rgba(17,17,17,.06)'; ctx.fill();
      ctx.setLineDash(ok ? [] : [6, 4]); ctx.lineWidth = ok ? 3 : 2; ctx.strokeStyle = ok ? '#2E9E5B' : INK; ctx.stroke(); ctx.setLineDash([]);
      const ty = oy + b.r0 * cell - 14;
      label(ctx, `합 ${b.sum}`, ox + ((b.c0 + b.c1 + 1) / 2) * cell, ty < 76 ? oy + (b.r1 + 1) * cell + 14 : ty, 16, ok ? '#2E9E5B' : INK);
    }
    if (over && hints.length) {
      hints.forEach((q, i) => {
        rr(ctx, ox + q.c0 * cell + 1, oy + q.r0 * cell + 1, (q.c1 - q.c0 + 1) * cell - 2, (q.r1 - q.r0 + 1) * cell - 2, 8);
        ctx.fillStyle = 'rgba(46,158,91,.16)'; ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = '#2E9E5B'; ctx.stroke();
        const bx = ox + q.c0 * cell + 5, by = oy + q.r0 * cell + 5;
        ctx.beginPath(); ctx.arc(bx, by, 10, 0, Math.PI * 2); outline(ctx, '#2E9E5B', 2);
        ctx.font = `900 12px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = WHITE;
        ctx.fillText(String(i + 1), bx, by + 0.5);
      });
      ctx.fillStyle = '#FFFDF0'; ctx.fillRect(0, 48, W, 30);
      label(ctx, '시간 끝 · 이런 묶음이 남아 있었어요', W / 2, 63, 16, '#2E9E5B');
    }
    drawFloats(ctx, floats, dt);
  }
  return {
    reset, update, draw,
    runBest: () => score,
    note: () => (over && hints.length ? `남은 묶음 ${hints.map((q) => q.vals.join('+')).join(' · ')}` : ''),
    down: (x, y) => { if (!over) { const p = cellAt(x, y); sel = { a: p, b: p }; } },
    move: (x, y, pressed) => { if (sel && pressed) sel.b = cellAt(x, y); },
    up: () => release(),
    debug: () => ({ grid: grid.map((r) => r.slice()), cell, ox, oy, score, left, boards, over, hints }),
    skip: (t) => { endAt = performance.now() + Math.min(left, t) * 1000; }, // 자동 검증용 (로컬 개발 서버의 __game으로만 부름)
  };
}

/* =================== 모달과 루프 =================== */
export const GAMES = {
  tower: { title: '301동 쌓기 랭킹', goal: '무너질 때까지 높이', how: '탭 또는 스페이스: 층 내려놓기', win: '', lose: '무너짐', make: (api) => makeStack(api, { endless: true }) },
  place: { title: '301동 쌓기', goal: '25층 쌓기', how: '탭 또는 스페이스: 층 내려놓기', win: '301동 완공', lose: '무너짐', make: makeStack },
  stairs: { title: '관악 계단 오르기', goal: '헛디디거나 숨찰 때까지', how: '다음 계단 방향을 ← → 버튼(또는 화면 왼쪽·오른쪽 탭)으로 · 시간 막대가 갈수록 빨리 줄어요', pad: true, win: '', lose: '굴러떨어짐', make: makeStairs },
  magpie: { title: '까치 날리기', goal: '건물 사이 틈 지나기', how: '탭 또는 스페이스: 날갯짓 · 지날수록 빨라지고 틈이 좁아져요', win: '', lose: '쿵', make: makeFlap },
  alarm: { title: '알람 끄기', goal: '울리는 알람 끄기', how: '울리는 알람을 탭 (키보드 1~9) · 놓치거나 빈 곳을 누르면 하트 -1', win: '', lose: '늦잠', make: makeAlarm },
  shuttle: { title: '셔틀 타이밍', goal: '정류장 칸에서 셔틀 세우기', how: '셔틀이 초록 정류장 칸 안에 있을 때 탭 또는 스페이스 · 칸은 좁아지고 셔틀은 빨라져요 · 놓치면 하트 -1', win: '', lose: '셔틀 놓침', make: makeShuttle },
  coffee: { title: '아아 따르기', goal: '노란 칸에 맞춰 따르기', how: '꾹 누르는 동안 커피가 차요 · 노란 칸에서 손 떼기 · 칸 밖이면 하트 -1, 넘치면 바로 끝', win: '', lose: '커피 쏟음', make: makeCoffee },
  acorn: { title: '도토리 피하기', goal: '떨어지는 도토리 피하기', how: '좌우로 끌거나 아래 버튼·화살표 키로 움직이기 · 피한 도토리 수가 기록 · 3번 맞으면 끝', pad: true, win: '', lose: '도토리 맞음', make: makeAcorn },
  numbers: { title: '번호표 순서대로', goal: '1부터 차례로 누르기', how: '흩어진 번호를 1부터 순서대로 탭 · 단계마다 번호가 하나씩 늘어요 · 틀리거나 시간이 끝나면 하트 -1', win: '', lose: '순서 꼬임', make: makeNumbers },
  stroop: { title: '굿모닝 색깔 맞히기', goal: '글자 말고 글자 색 고르기', how: '글자가 쓰인 색을 아래 버튼에서 고르기 (키보드 1~4) · 갈수록 시간이 짧아져요 · 틀리면 하트 -1', win: '', lose: '헷갈림', make: makeStroop },
  rope: { title: '줄넘기', goal: '걸릴 때까지 넘기', how: '줄이 발밑으로 올 때 탭 또는 스페이스 · 넘을수록 줄이 빨라져요 · 한 번 걸리면 끝', win: '', lose: '줄에 걸림', make: makeRope },
  lift: { title: '리프팅', goal: '공 떨어뜨리지 않기', how: '떨어지는 공을 탭해서 띄우기 · 공의 옆을 차면 반대쪽으로 날아가요 · 바닥에 닿으면 끝', win: '', lose: '공 떨어뜨림', make: makeLift },
  snake: { title: '김밥 꼬리잡기', goal: '김밥 먹고 길어지기', how: '밀어서(스와이프) 또는 화살표 키로 방향 바꾸기 · 짧게 탭하면 탭한 쪽으로 꺾어요 · 벽이나 꼬리에 닿으면 끝', win: '', lose: '쿵', make: makeSnake },
  bridge: { title: '잔디밭 다리 놓기', goal: '막대로 다음 잔디까지 건너기', how: '꾹 누르면 막대가 자라고 떼면 넘어져요 · 다음 잔디에 닿게 · 모자라거나 넘치면 풍덩', win: '', lose: '풍덩', make: makeBridge },
  orbit: { title: '빙글빙글', goal: '햇님 모으기', how: '얼굴이 원을 따라 돌아요 · 탭 또는 스페이스로 방향 바꾸기 · 노란 햇님은 먹고 빨간 알람은 피하기', win: '', lose: '알람에 부딪힘', make: makeOrbit },
  morning: { title: '굿모닝 게임', goal: '묶어서 합 10 만들기', how: '드래그로 네모를 그려 안에 든 숫자 합이 딱 10이면 사라져요 · 2분 동안 지운 얼굴 수가 기록 · 더 묶을 게 없으면 새 판', win: '', lose: '시간 끝', make: makeMorning },
  busrank: { title: '버스 피하기 랭킹', goal: '부딪힐 때까지 버티기', how: '아래 좌우 버튼 또는 화살표 키: 차선 이동 · 30초가 지나도 계속 빨라져요', pad: true, win: '', lose: '버스와 충돌', make: (api) => makeDodge(api, { endless: true }) },
  bus: { title: '버스 피하기', goal: '30초 버티기', how: '아래 좌우 버튼 또는 화살표 키: 차선 이동', pad: true, win: '무사 통과', lose: '버스와 충돌', make: makeDodge },
  gift: { title: '선물 받기', goal: '선물 25개', how: '좌우로 끌기: 이동 · 알람시계 하나라도 받으면 실패', win: '선물 25개 성공', lose: '늦잠', make: makeCatch },
  zodiac: { title: '별 잇기', goal: '반짝인 순서 기억하기', how: '반짝인 순서대로 별 탭 · 틀리면 그 단계부터 다시', win: '별 잇기 12단계 완성', lose: '순서 틀림', make: makeStars },
};

export function openGame(kind, { onClear, onClose, onMilestone, onRunEnd, mem = null } = {}) {
  const def = GAMES[kind];
  const root = document.createElement('div');
  root.className = 'game';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', def.title);
  root.innerHTML = `<div class="game-panel">
    <div class="game-top"><b class="game-title"></b><span class="game-score"></span><button type="button" class="game-close" aria-label="닫기">×</button></div>
    <div class="game-stage"><canvas></canvas>${def.pad ? `<div class="game-pad">
      <button type="button" data-dir="-1" aria-label="왼쪽 차선"><svg viewBox="0 0 24 24"><path d="M15 4 L7 12 L15 20" /></svg></button>
      <button type="button" data-dir="1" aria-label="오른쪽 차선"><svg viewBox="0 0 24 24"><path d="M9 4 L17 12 L9 20" /></svg></button>
    </div>` : ''}<div class="game-layer"></div></div>
  </div>`;
  root.querySelector('.game-title').textContent = def.title;
  document.body.append(root);
  const prevOverflow = document.documentElement.style.overflow;
  document.documentElement.style.overflow = 'hidden';
  const stage = root.querySelector('.game-stage');
  const canvas = root.querySelector('canvas');
  const layer = root.querySelector('.game-layer');
  const scoreEl = root.querySelector('.game-score');
  const ctx = canvas.getContext('2d');
  let phase = 'ready';
  let raf = 0;
  let last = performance.now();
  let lastScore = '';
  let pressed = false;
  const api = {
    W: 0, H: 0, mouse: false, mem, milestone: onMilestone || null,
    score(t) { if (t !== lastScore) { lastScore = t; scoreEl.textContent = t; } },
    buzz(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch { /* 무시 */ } },
    end(win) {
      if (phase !== 'play') return;
      reportRun();
      phase = win ? 'clear' : 'over';
      showLayer();
      if (win && onClear) onClear();
    },
  };
  const game = def.make(api);
  let runReported = true;
  function reportRun() {
    if (runReported) return;
    runReported = true;
    const best = game.runBest ? game.runBest() : 0;
    if (best > 0 && onRunEnd) onRunEnd(best);
  }
  function resize() {
    const r = stage.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio || 1);
    api.W = Math.max(1, r.width);
    api.H = Math.max(1, r.height);
    canvas.width = Math.round(api.W * dpr);
    canvas.height = Math.round(api.H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function button(text, cls, fn) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `btn ${cls}`;
    b.textContent = text;
    b.addEventListener('click', fn);
    return b;
  }
  function showLayer() {
    layer.hidden = phase === 'play';
    layer.replaceChildren();
    const h3 = document.createElement('h3');
    const p = document.createElement('p');
    if (phase === 'ready') {
      h3.textContent = def.goal;
      p.textContent = def.how;
      layer.append(h3, p);
      const note = game.note && game.note();
      if (note) { const n = document.createElement('p'); n.className = 'game-note'; n.textContent = note; layer.append(n); }
      layer.append(button(note ? '이어서 시작' : '시작', 'sun big', start));
      if (note && game.restart) layer.append(button('처음부터', '', () => { game.restart(); start(); }));
      setTimeout(() => layer.querySelector('button')?.focus(), 30);
    } else if (phase === 'over') {
      h3.textContent = def.lose;
      p.textContent = lastScore;
      layer.append(h3, p);
      const note = game.note && game.note();
      if (note) { const n = document.createElement('p'); n.className = 'game-note'; n.textContent = note; layer.append(n); }
      layer.append(button('다시', 'sun big', start));
      setTimeout(() => layer.querySelector('button')?.focus(), 30);
    } else if (phase === 'clear') {
      h3.textContent = def.win;
      p.textContent = kind === 'zodiac' ? '12단계 모두 성공' : '힌트 카드 열림';
      layer.append(h3, p, button(kind === 'zodiac' ? '닫기' : '힌트 보기', 'sun big', close));
      setTimeout(() => layer.querySelector('button')?.focus(), 30);
    }
  }
  function start() {
    resize();
    game.reset();
    runReported = false;
    phase = 'play';
    showLayer();
    last = performance.now();
  }
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (phase === 'play') game.update(dt);
    ctx.clearRect(0, 0, api.W, api.H);
    game.draw(ctx, phase === 'play' ? dt : 0);
    raf = requestAnimationFrame(loop);
  }
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const onDown = (e) => { if (phase !== 'play') return; e.preventDefault(); pressed = true; api.mouse = e.pointerType === 'mouse'; try { canvas.setPointerCapture(e.pointerId); } catch { /* 무시 */ } game.down?.(...pos(e)); };
  const onMove = (e) => { if (phase !== 'play') return; api.mouse = e.pointerType === 'mouse'; game.move?.(...pos(e), pressed); };
  const onUp = (e) => { if (phase !== 'play') return; pressed = false; game.up?.(...pos(e)); };
  const onKey = (e) => {
    if (e.key === 'Escape') { close(); return; }
    if (phase !== 'play') return;
    if ([' ', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp'].includes(e.key)) e.preventDefault();
    game.key?.(e.key, e.type === 'keydown', e.repeat);
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  addEventListener('keydown', onKey);
  addEventListener('keyup', onKey);
  const ro = new ResizeObserver(() => { const play = phase === 'play'; resize(); if (!play) game.reset(); });
  ro.observe(stage);
  function close() {
    if (phase === 'play') reportRun();
    cancelAnimationFrame(raf);
    ro.disconnect();
    removeEventListener('keydown', onKey);
    removeEventListener('keyup', onKey);
    root.remove();
    document.documentElement.style.overflow = prevOverflow;
    if (onClose) onClose(phase === 'clear');
  }
  for (const b of root.querySelectorAll('.game-pad button')) {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (phase === 'play') { game.nudge?.(Number(b.dataset.dir)); api.buzz(6); }
    });
  }
  root.querySelector('.game-close').addEventListener('click', close);
  root.addEventListener('click', (e) => { if (e.target === root) close(); });
  resize();
  game.reset();
  api.score('');
  showLayer();
  raf = requestAnimationFrame(loop);
  // 로컬 개발 서버에서만 자동 검증용 손잡이를 연다
  if (/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) window.__game = { win: () => api.end(true), lose: () => api.end(false), state: () => game.debug?.(), phase: () => phase, drop: () => game.down?.(0, 0), down: (x, y) => game.down?.(x, y), move: (x, y = 0) => game.move?.(x, y, true), up: (x, y) => game.up?.(x, y), key: (k, d = true) => game.key?.(k, d, false), nudge: (d) => game.nudge?.(d), skip: (t) => game.skip?.(t) };
  return { close };
}

/* =================== 둘이서 굿모닝 (협동) =================== */
// 판은 서버가 들고 있고, 여기선 그리기와 네모 고르기만. call(action, body) → 서버 응답 (room·pid·token은 부르는 쪽이 붙임)
export function openCoop({ id, view, call, onClose }) {
  const COLS = 8, ROWS = 12, MATE = '#4FA3E0', GREEN = '#2E9E5B';
  const root = document.createElement('div');
  root.className = 'game coop-game';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', '둘이서 굿모닝');
  root.innerHTML = `<div class="game-panel">
    <div class="game-top"><b class="game-title">둘이서 굿모닝</b><span class="game-score"></span><button type="button" class="game-close" aria-label="닫기">×</button></div>
    <div class="game-stage"><canvas></canvas><div class="game-layer"></div></div>
  </div>`;
  document.body.append(root);
  const prevOverflow = document.documentElement.style.overflow;
  document.documentElement.style.overflow = 'hidden';
  const stage = root.querySelector('.game-stage');
  const canvas = root.querySelector('canvas');
  const layer = root.querySelector('.game-layer');
  const scoreEl = root.querySelector('.game-score');
  const ctx = canvas.getContext('2d');
  let sid = id, cur = view, grid = null, ver = -1, skew = view ? view.now - Date.now() : 0;
  let W = 1, H = 1, cell = 10, ox = 0, oy = 0, sel = null, pops = [], floats = [], seen = new Set();
  let inflight = 0, pendN = 0, closed = false, pollT = 0, raf = 0, last = performance.now(), layerKey = '', pressed = false, gone = false, msg = '';
  let prac = null; // 기다리는 동안 혼자 연습하는 판 (내 화면에서만, 기록·점수 없음)
  const now = () => Date.now() + skew;
  const mySide = () => (cur && cur.side) || '';
  const mateNick = () => (mySide() === 'a' ? cur.b : cur.a) || '짝';
  function phase() {
    if (gone || !cur || cur.st === 'gone') return 'gone';
    if (cur.st === 'wait') return now() >= cur.waitUntil ? 'nobody' : 'wait';
    if (cur.st === 'done' || now() >= cur.endAt) return 'over';
    return now() < cur.startAt ? 'count' : 'play';
  }
  function layout() {
    cell = Math.floor(Math.min((W - 16) / COLS, (H - 104) / ROWS));
    ox = (W - cell * COLS) / 2;
    oy = 90 + (H - 104 - cell * ROWS) / 2;
  }
  function resize() {
    // 창이 커지는 애니메이션 중에도 실제 크기로 (getBoundingClientRect는 애니메이션 배율이 섞임)
    const dpr = Math.min(2, devicePixelRatio || 1);
    W = Math.max(1, stage.clientWidth); H = Math.max(1, stage.clientHeight);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layout();
  }
  const center = (i) => [ox + ((i % COLS) + 0.5) * cell, oy + (Math.floor(i / COLS) + 0.5) * cell];
  // 서버 판 받아들이기: 짝이 지운 칸은 파란색으로 터뜨림
  function adopt(v) {
    if (!v || v.id !== sid) return;
    skew = v.now - Date.now();
    cur = v;
    if (!v.grid) return;
    if (grid && v.ver > ver) {
      for (const m of v.moves || []) {
        if (seen.has(m.id)) continue;
        seen.add(m.id);
        if (m.s === v.side) continue;
        for (const i of m.c) if (grid[i]) { const [x, y] = center(i); pops.push({ x, y, v: grid[i], t: 0, mate: true }); }
        const [x, y] = center(m.c[0]);
        floatText(floats, `+${m.n}`, x, y - cell * 0.6, MATE);
        if (m.nb) floatText(floats, '새 판!', W / 2, H / 2, '#B8860B');
      }
    } else if (!grid) for (const m of v.moves || []) seen.add(m.id);
    if (v.ver > ver || !grid) { grid = v.grid.split('').map(Number); ver = v.ver; }
  }
  function box(g = grid) {
    if (!sel || !g) return null;
    const c0 = Math.min(sel.a[0], sel.b[0]), c1 = Math.max(sel.a[0], sel.b[0]), r0 = Math.min(sel.a[1], sel.b[1]), r1 = Math.max(sel.a[1], sel.b[1]);
    let sum = 0, n = 0;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const v = g[r * COLS + c]; if (v) { sum += v; n++; } }
    return { c0, c1, r0, r1, sum, n };
  }
  // 기다리는 동안 혼자 연습 (12/5 사용자 요청): 짝이 들어오면(서버 판이 시작되면) 바로 둘이서 판으로 넘어감
  const practicing = () => !!prac && phase() === 'wait';
  function hasMove(g) {
    const P = Array.from({ length: ROWS + 1 }, () => new Array(COLS + 1).fill(0));
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) P[r + 1][c + 1] = g[r * COLS + c] + P[r][c + 1] + P[r + 1][c] - P[r][c];
    for (let r0 = 0; r0 < ROWS; r0++) for (let r1 = r0; r1 < ROWS; r1++) for (let c0 = 0; c0 < COLS; c0++) for (let c1 = c0; c1 < COLS; c1++) {
      const s = P[r1 + 1][c1 + 1] - P[r0][c1 + 1] - P[r1 + 1][c0] + P[r0][c0];
      if (s === 10) return true;
      if (s > 10) break;
    }
    return false;
  }
  function pracGrid() {
    let g;
    do g = Array.from({ length: ROWS * COLS }, () => 1 + Math.floor(Math.random() * 9)); while (!hasMove(g));
    return g;
  }
  function pracRelease() {
    const b = box(prac.grid);
    sel = null;
    if (!b || b.sum !== 10) return;
    for (let r = b.r0; r <= b.r1; r++) for (let c = b.c0; c <= b.c1; c++) {
      const i = r * COLS + c;
      if (prac.grid[i]) { const [x, y] = center(i); pops.push({ x, y, v: prac.grid[i], t: 0 }); prac.grid[i] = 0; }
    }
    prac.n += b.n;
    floatText(floats, `+${b.n}`, ox + ((b.c0 + b.c1 + 1) / 2) * cell, oy + b.r0 * cell, GREEN);
    try { if (navigator.vibrate) navigator.vibrate(8); } catch { /* 무시 */ }
    if (!hasMove(prac.grid)) { prac.grid = pracGrid(); floatText(floats, '새 판!', W / 2, H / 2, '#B8860B'); }
  }
  const cellAt = (x, y) => [clamp(Math.floor((x - ox) / cell), 0, COLS - 1), clamp(Math.floor((y - oy) / cell), 0, ROWS - 1)];
  let views = null; // 보낸 네모들이 다 돌아오기 전에 받은 판은 마지막에 한꺼번에
  async function release() {
    if (practicing()) { pracRelease(); return; }
    const b = box();
    sel = null;
    if (!b || phase() !== 'play' || b.sum !== 10) return;
    for (let r = b.r0; r <= b.r1; r++) for (let c = b.c0; c <= b.c1; c++) {
      const i = r * COLS + c;
      if (grid[i]) { const [x, y] = center(i); pops.push({ x, y, v: grid[i], t: 0 }); grid[i] = 0; }
    }
    floatText(floats, `+${b.n}`, ox + ((b.c0 + b.c1 + 1) / 2) * cell, oy + b.r0 * cell, GREEN);
    try { if (navigator.vibrate) navigator.vibrate(8); } catch { /* 무시 */ }
    inflight++; pendN += b.n;
    let res = null;
    try {
      res = await call('coop_move', { id: sid, r0: b.r0, c0: b.c0, r1: b.r1, c1: b.c1 });
    } catch { /* 아래에서 다시 받음 */ }
    inflight--; pendN -= b.n;
    if (res && res.view) {
      for (const m of res.view.moves || []) if (m.s === res.view.side) seen.add(m.id);
      const lastMine = (res.view.moves || []).filter((m) => m.s === res.view.side).pop();
      if (res.ok && lastMine && lastMine.nb) floatText(floats, '새 판!', W / 2, H / 2, '#B8860B');
      if (!res.ok && phase() === 'play') floatText(floats, '짝이 먼저 지웠어요', W / 2, oy - 8, MATE);
      views = res.view;
    }
    if (!inflight) { ver = -1; adopt(views || cur); views = null; }
  }
  async function poll() {
    if (closed) return;
    try {
      const r = await call('coop_get', { id: sid });
      if (closed) return;
      if (inflight) views = r.view; else adopt(r.view);
    } catch (e) {
      if (e && e.code === 'coop_gone') gone = true;
    }
    const ph = phase();
    pollT = setTimeout(poll, ph === 'play' || ph === 'count' ? 450 : ph === 'over' ? (cur && cur.result ? 2500 : 900) : 1200);
  }
  function btn(text, cls, fn) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = `btn ${cls}`; b.textContent = text;
    b.addEventListener('click', fn);
    return b;
  }
  const el = (tag, text, cls = '') => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
  async function rematch() {
    try {
      const r = await call('coop_open', { after: sid });
      switchTo(r.id, r.view);
    } catch (e) { msg = '다시 찾지 못했어요 · 닫고 다시 해 주세요'; layerKey = ''; }
  }
  async function joinNext() {
    try {
      const r = await call('coop_join', { id: cur.next });
      switchTo(cur.next, r.view);
    } catch (e) { msg = e && e.code === 'coop_gone' ? '그 판은 이미 시작했거나 끝났어요' : '들어가지 못했어요'; layerKey = ''; }
  }
  function switchTo(nid, v) {
    sid = nid; cur = v; grid = null; ver = -1; seen = new Set(); pops = []; floats = []; sel = null; msg = ''; layerKey = ''; gone = false;
    adopt(v);
    clearTimeout(pollT); poll();
  }
  function renderLayer() {
    const ph = phase();
    const key = [ph, sid, cur && cur.result ? 'r' : '', cur && cur.next, msg, practicing() ? 'p' : ''].join('|');
    layer.hidden = ph === 'play' || ph === 'count' || practicing();
    if (key === layerKey) return;
    layerKey = key;
    layer.replaceChildren();
    if (ph === 'wait') {
      layer.append(el('h3', '같이 할 사람 기다리는 중'), el('p', '홈과 랭킹 게임 탭에 내 닉네임이 떠요 · 단톡방에 알려 보세요'), el('p', '', 'game-note coop-left'),
        btn('기다리는 동안 혼자 연습', 'sun big', () => { prac = prac || { grid: pracGrid(), n: 0 }; layerKey = ''; }), btn('그만 기다리기', '', close));
    } else if (ph === 'nobody') {
      layer.append(el('h3', '아무도 안 왔어요'), el('p', '5분이 지나 목록에서 내려갔어요'), btn('다시 찾기', 'sun big', rematch), btn('닫기', '', close));
    } else if (ph === 'gone') {
      layer.append(el('h3', '판이 없어졌어요'), btn('닫기', 'sun big', close));
    } else if (ph === 'over') {
      const mine = mySide() === 'a' ? cur.sa : cur.sb;
      const mate = mySide() === 'a' ? cur.sb : cur.sa;
      layer.append(el('h3', `둘이서 ${cur.score}개`), el('p', `나 ${mine}개 · ${mateNick()} ${mate}개`));
      const r = cur.result;
      if (!r) layer.append(el('p', '기록 정리 중'));
      else {
        const bits = [];
        if (r.rec) bits.push(r.recPts ? `방 신기록 · 둘 다 +${r.recPts}점` : '방 신기록');
        if (r.playPts) bits.push(`판 보상 · 둘 다 +${r.playPts}점`);
        bits.push(`이 짝 최고 ${r.pairBest}개`);
        layer.append(el('p', bits.join(' · '), 'game-note'));
      }
      if (cur.next && cur.nextBy && cur.nextBy === mateNick()) layer.append(btn(`${cur.nextBy}님이 한 판 더 하재요 · 같이 하기`, 'sun big', joinNext));
      else layer.append(btn('한 판 더 (다시 사람 찾기)', 'sun big', rematch));
      layer.append(btn('닫기', '', close));
    }
    if (msg) layer.append(el('p', msg));
    setTimeout(() => layer.querySelector('button')?.focus(), 30);
  }
  function tface(x, y, r, v, fill) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    outline(ctx, fill, Math.max(1.6, r * 0.1));
    ctx.lineWidth = Math.max(1.4, r * 0.09); ctx.lineCap = 'round'; ctx.strokeStyle = INK;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(x + s * r * 0.4, y - r * 0.28, r * 0.17, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
    ctx.font = `900 ${Math.round(r * 0.95)}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = MOUTH;
    ctx.fillText(String(v), x, y + r * 0.3);
  }
  function drawFaces(g, b, dt) {
    const fr = cell * 0.44;
    for (let i = 0; i < ROWS * COLS; i++) {
      const v = g[i];
      if (!v) continue;
      const r = Math.floor(i / COLS), c = i % COLS;
      const hot = b && c >= b.c0 && c <= b.c1 && r >= b.r0 && r <= b.r1;
      tface(ox + (c + 0.5) * cell, oy + (r + 0.5) * cell, fr, v, hot ? WHITE : SUN);
    }
    for (const p of pops) {
      p.t += dt;
      ctx.globalAlpha = clamp(1 - p.t / 0.4, 0, 1);
      tface(p.x, p.y - p.t * 60, fr * (1 + p.t * 1.2), p.v, p.mate ? '#BFE3FA' : SUN);
      ctx.globalAlpha = 1;
    }
    pops = pops.filter((p) => p.t < 0.4);
    if (b) {
      const ok = b.sum === 10;
      rr(ctx, ox + b.c0 * cell + 1, oy + b.r0 * cell + 1, (b.c1 - b.c0 + 1) * cell - 2, (b.r1 - b.r0 + 1) * cell - 2, 8);
      ctx.fillStyle = ok ? 'rgba(46,158,91,.22)' : 'rgba(17,17,17,.06)'; ctx.fill();
      ctx.setLineDash(ok ? [] : [6, 4]); ctx.lineWidth = ok ? 3 : 2; ctx.strokeStyle = ok ? GREEN : INK; ctx.stroke(); ctx.setLineDash([]);
      const ty = oy + b.r0 * cell - 14;
      label(ctx, `합 ${b.sum}`, ox + ((b.c0 + b.c1 + 1) / 2) * cell, ty < 88 ? oy + (b.r1 + 1) * cell + 14 : ty, 16, ok ? GREEN : INK);
    }
  }
  function drawPrac(dt) {
    const left = Math.max(0, Math.ceil((cur.waitUntil - now()) / 1000));
    scoreEl.textContent = `연습 ${prac.n}개`;
    label(ctx, `혼자 연습 ${prac.n}개`, W / 2, 24, 22);
    label(ctx, `짝 기다리는 중 ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`, W / 2, 50, 14, MATE);
    label(ctx, '연습은 기록·점수 없음 · 짝이 들어오면 바로 둘이서 시작', W / 2, 74, 12, '#6B6B60');
    drawFaces(prac.grid, pressed ? box(prac.grid) : null, dt);
    drawFloats(ctx, floats, dt);
  }
  function draw(dt) {
    ctx.fillStyle = '#FFFDF0'; ctx.fillRect(0, 0, W, H);
    const ph = phase();
    if (practicing()) { drawPrac(dt); return; }
    if (!cur || !grid) return;
    const total = (cur.score || 0) + pendN;
    const mine = (mySide() === 'a' ? cur.sa : cur.sb) + pendN;
    const mate = mySide() === 'a' ? cur.sb : cur.sa;
    const left = clamp((cur.endAt - now()) / 1000, 0, 120);
    const T = Math.max(1, (cur.endAt - cur.startAt) / 1000);
    scoreEl.textContent = `${total}개`;
    const bw = Math.min(W - 40, 320);
    rr(ctx, (W - bw) / 2, 66, bw, 12, 6); outline(ctx, WHITE, 2.4);
    rr(ctx, (W - bw) / 2 + 2, 68, Math.max(0, (bw - 4) * Math.min(1, left / T)), 8, 4);
    ctx.fillStyle = left < 20 ? MOUTH : GREEN; ctx.fill();
    label(ctx, `둘이서 ${total}개`, W / 2, 24, 22);
    label(ctx, `나 ${mine}`, 18, 50, 14, GREEN, 'left');
    label(ctx, `${mateNick()} ${mate}`, W / 2, 50, 14, MATE);
    label(ctx, `${Math.ceil(left)}초`, W - 18, 50, 14, left < 20 ? MOUTH : '#6B6B60', 'right');
    const b = ph === 'play' ? box() : null;
    drawFaces(grid, b, dt);
    if (ph === 'count') {
      ctx.fillStyle = 'rgba(255,253,240,.78)'; ctx.fillRect(0, 0, W, H);
      label(ctx, String(Math.max(1, Math.ceil((cur.startAt - now()) / 1000))), W / 2, H / 2 - 10, 72);
      label(ctx, `${mateNick()}님과 같은 판을 같이 지워요`, W / 2, H / 2 + 50, 16, '#3A3520');
    }
    drawFloats(ctx, floats, dt);
  }
  function loop(t) {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    if (prac && !['wait', 'nobody'].includes(phase())) { prac = null; sel = null; pressed = false; pops = []; floats = []; }
    renderLayer();
    const lt = layer.querySelector('.coop-left');
    if (lt && cur) lt.textContent = `${Math.max(0, Math.ceil((cur.waitUntil - now()) / 1000))}초 더 기다려요`;
    ctx.clearRect(0, 0, W, H);
    draw(dt);
    raf = requestAnimationFrame(loop);
  }
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener('pointerdown', (e) => { if (phase() !== 'play' && !practicing()) return; e.preventDefault(); pressed = true; try { canvas.setPointerCapture(e.pointerId); } catch { /* 무시 */ } const p = cellAt(...pos(e)); sel = { a: p, b: p }; });
  canvas.addEventListener('pointermove', (e) => { if (sel && pressed) sel.b = cellAt(...pos(e)); });
  const up = () => { if (!pressed) return; pressed = false; release(); };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  addEventListener('keydown', onKey);
  const ro = new ResizeObserver(() => resize());
  ro.observe(stage);
  function close() {
    if (closed) return;
    closed = true;
    if (phase() === 'wait' || phase() === 'nobody') call('coop_cancel', { id: sid }).catch(() => {});
    clearTimeout(pollT);
    cancelAnimationFrame(raf);
    ro.disconnect();
    removeEventListener('keydown', onKey);
    root.remove();
    document.documentElement.style.overflow = prevOverflow;
    if (onClose) onClose();
  }
  root.querySelector('.game-close').addEventListener('click', close);
  resize();
  adopt(view);
  raf = requestAnimationFrame(loop);
  poll();
  // 로컬 개발 서버에서만 자동 검증용 손잡이
  if (/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) window.__coop = { state: () => ({ grid: grid && grid.slice(), side: mySide(), phase: phase(), cur, cell, ox, oy, practicing: practicing(), prac: prac && { n: prac.n, grid: prac.grid.slice() } }), pick: (r0, c0, r1, c1) => { sel = { a: [c0, r0], b: [c1, r1] }; return release(); } };
  return { close };
}
