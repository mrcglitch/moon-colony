// Moon Colony Day 1 reel (driven by the real data/colony.json). Renders the site's own pixel world along a scripted
// camera path, with titles, effects and a HUD, at 1080x1920.
// record.mjs calls window.renderFrame(i) for every frame and pipes it to ffmpeg.

import { World, L, PAL, mulberry } from '../js/world.js';
import { buildModel } from '../js/model.js';

Math.random = mulberry(20261210); // same video every render

const FPS = 60, OW = 1080, OH = 1920;

// Scene start times (seconds). Re-time these to the VO.
// Timed to the voiceover (audio/day1/vo.mp3).
const T = { end: 38.6, card: 32.3 };

const canvas = document.getElementById('film');
const ctx = canvas.getContext('2d');
const up = document.createElement('canvas');
const uctx = up.getContext('2d');

const world = new World({ skyPad: 1500, groundPad: 400 });

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const prog = (t, a, b) => clamp((t - a) / (b - a));
const E = {
  lin: (k) => k,
  io: (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2),
  io5: (k) => (k < 0.5 ? 16 * k ** 5 : 1 - Math.pow(-2 * k + 2, 5) / 2),
  out: (k) => 1 - Math.pow(1 - k, 3),
  back: (k) => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); },
};

const YEL = '#ffd23d', CYAN = '#4de1ff', GREEN = '#5bd46a', INK = '#05060f';
const PIX = (w, s) => `400 ${Math.round(s * 1.2)}px "Jersey 15"`;
const SANS = (w, s) => `${w} ${s}px "Space Grotesk"`;


// ---- real data -----------------------------------------------------------------
let DATA = null;
const NAMES_SHOWN = [[0, 3.5, 5.5], [8, 5.8, 7.3], [7, 7.5, 9.0], [9, 9.2, 11.2]]; // [resident index, from, to]
const ARRIVE0 = 2.4, ARRIVE_DT = 0.46;
const BEACON_AT = [22.5, 23.1, 23.7];

function stateAt(t) {
  const n = DATA.colonists.length - 1;
  return {
    oxygen: Math.round(100 - 5 * E.io(prog(t, 0.6, 1.8))),
    nCol: clamp(Math.floor((t - ARRIVE0) / ARRIVE_DT) + 1, 0, n),
    beacon: BEACON_AT.filter((b) => t >= b).length,
  };
}

const fx = [], shakes = [], flashes = [];
let curKey = null, prevS = null, S = null, M = null;

function sync(t) {
  const s = stateAt(t);
  const key = JSON.stringify(s);
  if (key === curKey) return s;
  const d = { ...DATA, colonists: DATA.colonists.slice(0, 1 + s.nCol), oxygen: { ...DATA.oxygen, level: s.oxygen } };
  M = buildModel(d);
  M.beacon = s.beacon;
  world.build(M);
  if (prevS) {
    for (let i = prevS.nCol; i < s.nCol; i++) {
      const c = M.residents[i];
      const a = c && world.findActor(c);
      if (a) fx.push({ kind: 'puff', t, x: a.x + 2, y: a.y - 5, col: GREEN });
    }
    for (let k = prevS.beacon; k < s.beacon; k++) {
      const g = world.beaconGeom(k);
      fx.push({ kind: 'flash', t, x: L.BEACON_X - 14, y: g.yt, w: 29, h: L.SEG_H, col: CYAN, dur: 0.35 });
      flashes.push({ t, a: 0.1, dur: 0.25, col: CYAN });
    }
  }
  curKey = key; prevS = s;
  return s;
}

function px(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }

function drawWorldExtras(t) {
  const c = world.bctx;
  // an oxygen canister on a parachute, the next one, dropping toward the tank
  const c0 = 29.7, c1 = 31.5;
  if (t >= c0 && t < c1 + 0.5) {
    const k = prog(t, c0, c1);
    const tx = L.TANK_X + 7, ty = world.tankTop - 3;
    const y = lerp(ty - 210, ty, 1 - Math.pow(1 - k, 1.6));
    const x = tx + Math.sin(k * 9) * 5 * (1 - k);
    const chute = t < c1 ? 1 : 1 - prog(t, c1, c1 + 0.5);
    if (chute > 0) {
      c.globalAlpha = chute;
      const cy = y - 24;
      for (let dy = 0; dy <= 8; dy++) {
        const hw = Math.round(Math.sqrt(64 - dy * dy) * 1.3);
        for (let dx = -hw; dx <= hw; dx++) px(c, x + dx, cy - dy, 1, 1, Math.floor((dx + 20) / 4) % 2 ? '#ffffff' : '#ff9a3c');
      }
      for (const sx of [-10, -4, 4, 10]) {
        const n = 14;
        for (let i = 0; i <= n; i++) px(c, lerp(x + sx, x + (sx > 0 ? 2 : -2), i / n), lerp(cy, y - 10, i / n), 1, 1, '#b6c0d3');
      }
      c.globalAlpha = 1;
    }
    if (t < c1) {
      px(c, x - 3, y - 10, 7, 10, '#4de1ff'); px(c, x - 3, y - 10, 7, 1, '#e6ebf3');
      px(c, x - 3, y - 6, 7, 2, '#ffffff'); px(c, x - 2, y - 9, 1, 8, '#a6f2ff'); px(c, x - 1, y - 12, 3, 2, '#7f8aa2');
    }
  }
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i];
    const age = t - f.t, dur = f.dur || 0.45;
    if (age > dur) { fx.splice(i, 1); continue; }
    const k = age / dur;
    if (f.kind === 'flash') { c.globalAlpha = (1 - k) * 0.85; px(c, f.x, f.y, f.w, f.h, f.col); c.globalAlpha = 1; }
    else if (f.kind === 'puff') {
      c.globalAlpha = 1 - k;
      for (let j = 0; j < 10; j++) { const ang = (j / 10) * Math.PI * 2, r = 2 + E.out(k) * 9; px(c, f.x + Math.cos(ang) * r, f.y + Math.sin(ang) * r * 0.8, 1, 1, f.col); }
      c.globalAlpha = 1;
    }
  }
}

// ---- camera --------------------------------------------------------------------
const C = (x, wy, sy, z) => ({ x, y: wy - (sy - OH / 2) / z, z });
const G = () => world.G;
const KF = [
  [0.0, () => C(420, G() - 40, 1350, 2.0)],
  [2.3, () => C(405, G() - 28, 1280, 5.6), 'io'],
  [5.0, () => C(408, G() - 28, 1280, 5.7), 'lin'],
  [5.9, () => C(250, G() - 24, 1290, 5.2), 'io'],
  [16.0, () => C(252, G() - 24, 1290, 5.5), 'lin'],
  [16.9, () => C(410, G() - 66, 1240, 5.0), 'io'],
  [21.4, () => C(410, G() - 68, 1230, 5.2), 'lin'],
  [22.3, () => C(118, G() - 30, 1330, 5.4), 'io'],
  [26.3, () => C(118, G() - 34, 1320, 5.6), 'lin'],
  [27.0, () => C(298, G() - 80, 1240, 5.2), 'io'],
  [31.5, () => C(298, G() - 80, 1240, 5.4), 'lin'],
  [32.4, () => C(560, G() - 20, 1430, 1.1), 'io'],
  [38.6, () => C(560, G() - 20, 1430, 1.18), 'lin'],
];

function camTarget(t) {
  let i = 0;
  while (i < KF.length - 1 && KF[i + 1][0] <= t) i++;
  const a = KF[i], b = KF[Math.min(i + 1, KF.length - 1)];
  const A = a[1]();
  if (a === b) return A;
  const B = b[1]();
  const k = E[b[2] || 'io'](prog(t, a[0], b[0]));
  return { x: lerp(A.x, B.x, k), y: lerp(A.y, B.y, k), z: Math.exp(lerp(Math.log(A.z), Math.log(B.z), k)) };
}

let cam = null;
function updateCam(t) {
  const tg = camTarget(t);
  if (!cam) cam = { ...tg };
  else {
    const k = 0.2;
    cam.x = lerp(cam.x, tg.x, k);
    cam.y = lerp(cam.y, tg.y, k);
    cam.z = Math.exp(lerp(Math.log(cam.z), Math.log(tg.z), k));
  }
  const hw = OW / cam.z / 2, hh = OH / cam.z / 2;
  cam.x = clamp(cam.x, hw, world.W - hw);
  cam.y = clamp(cam.y, hh, world.H - hh);
  let sx = 0, sy = 0;
  for (const s of shakes) {
    const age = t - s.t;
    if (age < 0 || age > 0.6) continue;
    const amp = s.amp * Math.exp(-age * 7);
    sx += Math.sin(age * 90) * amp; sy += Math.cos(age * 73) * amp * 0.7;
  }
  return { ...cam, shx: sx, shy: sy };
}

// Crisp pixel scaling: upscale by a whole number with no smoothing, then
// resample smoothly to the exact zoom. No shimmering when the camera moves.
let V = null;
function blit(cv) {
  const vw = OW / cv.z, vh = OH / cv.z;
  const sx = cv.x - vw / 2, sy = cv.y - vh / 2;
  const Z = Math.max(1, Math.ceil(cv.z - 0.001));
  const ix = Math.max(0, Math.floor(sx)), iy = Math.max(0, Math.floor(sy));
  const iw = Math.min(world.W - ix, Math.ceil(vw) + 2), ih = Math.min(world.H - iy, Math.ceil(vh) + 2);
  if (up.width !== iw * Z || up.height !== ih * Z) { up.width = iw * Z; up.height = ih * Z; }
  uctx.imageSmoothingEnabled = false;
  uctx.drawImage(world.buf, ix, iy, iw, ih, 0, 0, iw * Z, ih * Z);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(up, (sx - ix) * Z, (sy - iy) * Z, vw * Z, vh * Z, cv.shx, cv.shy, OW, OH);
  V = { sx, sy, z: cv.z, shx: cv.shx, shy: cv.shy };
}
const toScreen = (wx, wy) => ({ x: (wx - V.sx) * V.z + V.shx, y: (wy - V.sy) * V.z + V.shy });

// ---- type ----------------------------------------------------------------------
// "WE'RE STRANDED\nON THE *MOON*" — *words* are yellow.
function parse(str) {
  return str.split('\n').map((line) => line.split(' ').filter(Boolean).map((w) => {
    const hl = w.includes('*');
    return [w.replace(/\*/g, ''), hl ? YEL : '#ffffff'];
  }));
}

function title(str, t, t0, t1, o = {}) {
  if (t < t0 || t > t1 + 0.22) return;
  const lines = parse(str);
  const size = o.size || 104, lh = size * 1.02;
  const y0 = o.y ?? 560;
  const out = E.io(prog(t, t1, t1 + 0.22));
  ctx.save();
  ctx.font = PIX(700, size);
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'miter';
  const space = size * 0.3;
  let wi = 0;
  lines.forEach((words, li) => {
    const widths = words.map(([w]) => ctx.measureText(w).width);
    const total = widths.reduce((a, b) => a + b, 0) + space * (words.length - 1);
    let x = OW / 2 - total / 2;
    const y = y0 + li * lh - out * 40;
    words.forEach(([w, col], k) => {
      const lt = t - t0 - wi * 0.075;
      wi++;
      if (lt >= 0) {
        const pop = lt < 0.18 ? lerp(1.45, 1, E.back(lt / 0.18)) : 1;
        ctx.globalAlpha = clamp(lt / 0.05) * (1 - out);
        ctx.save();
        ctx.translate(x + widths[k] / 2, y);
        ctx.scale(pop, pop);
        const sh = Math.round(size * 0.075);
        ctx.fillStyle = INK; ctx.fillText(w, -widths[k] / 2 + sh, sh);
        ctx.lineWidth = Math.round(size * 0.1); ctx.strokeStyle = INK; ctx.strokeText(w, -widths[k] / 2, 0);
        ctx.fillStyle = col; ctx.fillText(w, -widths[k] / 2, 0);
        ctx.restore();
      }
      x += widths[k] + space;
    });
  });
  ctx.restore();
}

function kicker(text, t, t0, t1, y, col = CYAN) {
  if (t < t0 || t > t1 + 0.2) return;
  const a = clamp((t - t0) / 0.2) * (1 - prog(t, t1, t1 + 0.2));
  const slide = (1 - E.out(clamp((t - t0) / 0.3))) * 24;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.font = SANS(700, 38);
  ctx.letterSpacing = '7px';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width;
  const x = OW / 2 - w / 2 + 14;
  ctx.fillStyle = col;
  ctx.fillRect(x - 36, y - 8 + slide, 16, 16);
  ctx.fillStyle = INK; ctx.fillText(text, x + 3, y + 3 + slide);
  ctx.fillStyle = col; ctx.fillText(text, x, y + slide);
  ctx.restore();
}

function tagAt(text, x, y, o = {}) {
  const size = o.size || 30;
  ctx.save();
  ctx.globalAlpha = o.a ?? 1;
  ctx.font = SANS(700, size);
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + size * 0.8;
  const h = size * 1.55;
  let lx = Math.round(x - w / 2);
  lx = clamp(lx, 24, OW - 24 - w);
  const ly = Math.round(y - h / 2);
  ctx.fillStyle = '#000'; ctx.fillRect(lx + 5, ly + 5, w, h);
  ctx.fillStyle = o.bg || 'rgba(5,6,15,0.9)'; ctx.fillRect(lx, ly, w, h);
  if (o.border) { ctx.strokeStyle = o.border; ctx.lineWidth = 3; ctx.strokeRect(lx + 1.5, ly + 1.5, w - 3, h - 3); }
  ctx.fillStyle = o.color || '#fff';
  ctx.fillText(text, lx + size * 0.4, y + 1);
  ctx.restore();
}

function box(x, y, w, h, o = {}) {
  ctx.fillStyle = '#000'; ctx.fillRect(x + 6, y + 6, w, h);
  ctx.fillStyle = o.bg || '#0b0e1f'; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = o.border || '#262d55'; ctx.lineWidth = 4; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
}


function hud(t, s) {
  const a = clamp((t - 0.6) / 0.4) * (1 - prog(t, T.card, T.card + 0.4));
  if (a <= 0) return;
  ctx.save();
  ctx.globalAlpha = a;
  box(48, 150, 380, 74);
  ctx.font = PIX(700, 36); ctx.textBaseline = 'middle';
  ctx.fillStyle = YEL; ctx.fillText('MOON COLONY', 70, 187);
  ctx.font = SANS(700, 22); ctx.fillStyle = CYAN; ctx.fillText('● DAY 1', 330, 189);
  const ox = OW - 48 - 330;
  box(ox, 150, 330, 74);
  ctx.font = PIX(700, 30); ctx.fillStyle = '#a3abd3'; ctx.fillText('O2', ox + 20, 187);
  const col = s.oxygen > 50 ? CYAN : s.oxygen > 25 ? '#ffcf3d' : '#ff4d5e';
  ctx.fillStyle = '#05060f'; ctx.fillRect(ox + 70, 175, 160, 24);
  ctx.fillStyle = col; ctx.fillRect(ox + 72, 177, 156 * s.oxygen / 100, 20);
  ctx.font = PIX(700, 32); ctx.fillStyle = col; ctx.fillText(`${s.oxygen}%`, ox + 242, 188);
  box(ox, 236, 330, 54);
  ctx.font = SANS(700, 20); ctx.fillStyle = '#a3abd3'; ctx.fillText('BEACON', ox + 20, 264);
  for (let i = 0; i < 20; i++) { ctx.fillStyle = i < s.beacon ? CYAN : '#1d2240'; ctx.fillRect(ox + 128 + i * 9.6, 254, 7, 20); }
  // colonist counter, left
  box(48, 236, 380, 54);
  ctx.font = SANS(700, 20); ctx.fillStyle = '#a3abd3'; ctx.fillText('COLONISTS', 70, 264);
  ctx.font = PIX(700, 30); ctx.fillStyle = GREEN; ctx.fillText(String(s.nCol), 250, 262);
  ctx.restore();
}

function actorOf(c) { return c && world.findActor(c); }

function worldTags(t, s) {
  // name + job chips for the colonists the voice mentions
  for (const [idx, t0, t1] of NAMES_SHOWN) {
    if (t < t0 || t > t1 + 0.2) continue;
    const c = M.residents[idx], a = actorOf(c);
    if (!a) continue;
    const p = toScreen(a.x + 2.5, a.y - 10);
    const al = clamp((t - t0) / 0.2) * (1 - prog(t, t1, t1 + 0.2));
    const nm = DATA.colonists[idx + 1].name;
    tagAt(`${nm} · ${c.role}`, p.x, p.y - 60, { size: 30, bg: GREEN, color: INK, a: al });
  }
  // a quick green name tag as each person arrives
  for (let i = 0; i < s.nCol; i++) {
    const t0 = ARRIVE0 + i * ARRIVE_DT;
    if (t < t0 || t > t0 + 0.7 || NAMES_SHOWN.some(([k]) => k === i)) continue;
    const c = M.residents[i], a = actorOf(c);
    if (!a || c.home?.kind !== 'dorm') continue;
    const p = toScreen(a.x + 2.5, a.y - 10);
    tagAt(DATA.colonists[i + 1].name, p.x, p.y - 30 - (i % 3) * 38, { size: 22, bg: GREEN, color: INK, a: 1 - prog(t, t0 + 0.45, t0 + 0.7) });
  }
  // crater camp counter
  if (t >= 12.6 && t < 16.2) {
    const camp = M.residents.filter((c) => c.home?.kind === 'camp').length;
    const p = toScreen(L.CAMP_X, world.G - 38);
    tagAt(`CRATER CAMP · ${camp} OUTSIDE`, p.x + 40, p.y - 60, { size: 34, color: '#ffcf3d', border: '#ffcf3d', a: clamp((t - 12.6) / 0.25) * (1 - prog(t, 16.0, 16.2)) });
  }
  // next room panels
  if (t >= 16.8 && t < 21.6) {
    const p = toScreen(L.DORM_X + L.DORM_W / 2, world.dormTop - 4 - L.MOD_H);
    tagAt(`PANELS ${DATA.stats.followers} / 20`, p.x, p.y - 70, { size: 38, color: YEL, border: YEL, a: clamp((t - 16.8) / 0.25) * (1 - prog(t, 21.4, 21.6)) });
  }
  // beacon progress
  if (t >= 22.4 && t < 26.6) {
    const p = toScreen(L.BEACON_X + 18, world.beaconTop - 4);
    tagAt(`${s.beacon} / 20`, p.x + 90, p.y, { size: 40, color: CYAN, border: CYAN, a: clamp((t - 22.4) / 0.2) * (1 - prog(t, 26.4, 26.6)) });
  }
  // shares and the next canister
  if (t >= 27.2 && t < 32.0) {
    const p = toScreen(L.TANK_X + 7, world.tankTop);
    tagAt(`SHARES ${DATA.stats.shares} / 10`, p.x, p.y - 60, { size: 38, color: CYAN, border: CYAN, a: clamp((t - 27.2) / 0.25) * (1 - prog(t, 31.8, 32.0)) });
  }
}

function texts(t) {
  title('DAY *1*', t, 0.3, 2.2, { y: 560, size: 170 });
  kicker('MOVED IN', t, 2.5, 11.2, 420, GREEN);
  title('*18* OF YOU\nMOVED IN', t, 2.6, 11.2, { y: 540, size: 104 });
  kicker('PROBLEM', t, 11.7, 16.0, 420, '#ffcf3d');
  title('*6* BUNKS.\n*13* SLEEP OUTSIDE', t, 11.8, 16.0, { y: 540, size: 92 });
  kicker('NEXT ROOM', t, 16.4, 21.6, 420, YEL);
  title('*2* FOLLOWERS\n*2* PANELS', t, 16.5, 18.5, { y: 540, size: 100 });
  title('*18 MORE*\nBUILD A ROOM', t, 18.7, 21.6, { y: 540, size: 104 });
  kicker('THE BEACON', t, 22.0, 26.5, 420, CYAN);
  title('YOUR COMMENTS\nBUILT *3* SEGMENTS', t, 22.1, 24.5, { y: 540, size: 82 });
  title('*17* TO GO', t, 24.7, 26.5, { y: 540, size: 130 });
  kicker('SHARE = AIR', t, 26.8, 31.9, 420);
  title('*4 MORE*\nSHARES = AIR', t, 26.9, 31.9, { y: 540, size: 104 });
}

function endCard(t) {
  const T0 = T.card;
  if (t < T0 + 0.5) return;
  title('*MOON*\nCOLONY', t, T0 + 0.6, 99, { y: 420, size: 168 });
  const fade = (t0) => clamp((t - t0) / 0.35);
  const rise = (t0) => (1 - E.out(clamp((t - t0) / 0.45))) * 30;
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.globalAlpha = fade(T0 + 1.4);
  ctx.font = SANS(700, 42);
  ctx.fillStyle = INK; ctx.fillText('Stranded. Building our way home.', OW / 2 + 3, 712 + 3 + rise(T0 + 1.4));
  ctx.fillStyle = '#dfe5ff'; ctx.fillText('Stranded. Building our way home.', OW / 2, 712 + rise(T0 + 1.4));
  ctx.restore();
  [['FOLLOW', 'build'], ['COMMENT', 'move in'], ['SHARE', 'add air']].forEach(([a, b], i) => {
    const t0 = T0 + 2.0 + i * 0.15;
    if (t < t0) return;
    const k = E.back(clamp((t - t0) / 0.3));
    const w = 290, h = 120, gap = 22;
    const x = OW / 2 - (w * 3 + gap * 2) / 2 + i * (w + gap), y = 790;
    ctx.save();
    ctx.globalAlpha = clamp((t - t0) / 0.1);
    ctx.translate(x + w / 2, y + h / 2); ctx.scale(k, k); ctx.translate(-(x + w / 2), -(y + h / 2));
    box(x, y, w, h, { border: i === 1 ? YEL : '#262d55' });
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = PIX(700, 46); ctx.fillStyle = i === 1 ? YEL : '#ffffff'; ctx.fillText(a, x + w / 2, y + 48);
    ctx.font = SANS(600, 26); ctx.fillStyle = '#a3abd3'; ctx.fillText(b, x + w / 2, y + 90);
    ctx.restore();
  });
  title('*DAY 2 STARTS NOW*', t, T0 + 2.9, 99, { y: 1010, size: 78 });
  ctx.save();
  ctx.globalAlpha = fade(T0 + 3.5);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = SANS(700, 40);
  const cta = 'Comment your name + job to move in ↓';
  ctx.fillStyle = INK; ctx.fillText(cta, OW / 2 + 3, 1090 + 3 + rise(T0 + 3.5));
  ctx.fillStyle = '#ffffff'; ctx.fillText(cta, OW / 2, 1090 + rise(T0 + 3.5));
  ctx.font = SANS(700, 36);
  ctx.fillStyle = '#a3abd3'; ctx.fillText('@mooncolony1', OW / 2, 1160 + rise(T0 + 3.5));
  ctx.restore();
}

// ---- finishing layers ----------------------------------------------------------
const vignette = document.createElement('canvas');
vignette.width = OW; vignette.height = OH;
{
  const v = vignette.getContext('2d');
  const g = v.createRadialGradient(OW / 2, OH * 0.55, OH * 0.25, OW / 2, OH * 0.55, OH * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.55)');
  v.fillStyle = g; v.fillRect(0, 0, OW, OH);
  const top = v.createLinearGradient(0, 0, 0, 420);
  top.addColorStop(0, 'rgba(0,0,0,0.45)'); top.addColorStop(1, 'rgba(0,0,0,0)');
  v.fillStyle = top; v.fillRect(0, 0, OW, 420);
  v.fillStyle = 'rgba(0,0,0,0.06)';
  for (let y = 0; y < OH; y += 4) v.fillRect(0, y, OW, 1);
}

function finish(t) {
  ctx.drawImage(vignette, 0, 0);
  for (const f of flashes) {
    const age = t - f.t;
    if (age < 0 || age > f.dur) continue;
    ctx.globalAlpha = f.a * (1 - age / f.dur);
    ctx.fillStyle = f.col; ctx.fillRect(0, 0, OW, OH);
  }
  ctx.globalAlpha = 1;
  const fadeIn = 1 - clamp(t / 0.5);
  const fadeOut = prog(t, T.end - 0.4, T.end);
  const blackA = Math.max(fadeIn, fadeOut);
  if (blackA > 0) { ctx.fillStyle = `rgba(0,0,0,${blackA})`; ctx.fillRect(0, 0, OW, OH); }
}

// ---- frame ---------------------------------------------------------------------
let lastI = -1;
function step(i) {
  if (i !== lastI + 1) throw new Error(`frames must be rendered in order (got ${i} after ${lastI})`);
  lastI = i;
  const t = i / FPS;
  const s = sync(t);
  S = s;
  world.frame(20000 + t * 1000, 1000 / FPS);
  drawWorldExtras(t);
  const cv = updateCam(t);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#04050d';
  ctx.fillRect(0, 0, OW, OH);
  blit(cv);
  worldTags(t, s);
  hud(t, s);
  texts(t);
  endCard(t);
  finish(t);
}

window.filmFrames = Math.round(T.end * FPS);
window.stepFrame = (i) => { step(i); return true; };
window.renderFrame = (i) => { step(i); return canvas.toDataURL('image/png'); };
window.filmReady = (async () => {
  DATA = await (await fetch('/data/colony.json')).json();
  await Promise.all([document.fonts.load(PIX(700, 100)), document.fonts.load(SANS(700, 40)), document.fonts.load(SANS(600, 40))]);
  await document.fonts.ready;
  sync(0);
  return true;
})();
