// Moon Colony launch reel. Renders the site's own pixel world along a scripted
// camera path, with titles, effects and a HUD, at 1080x1920.
// record.mjs calls window.renderFrame(i) for every frame and pipes it to ffmpeg.

import { World, L, PAL, mulberry } from '../js/world.js';
import { buildModel } from '../js/model.js';

Math.random = mulberry(20261209); // same video every render

const FPS = 60, OW = 1080, OH = 1920;

// Scene start times (seconds). Re-time these to the VO.
const T = { s1: 0, s2: 4, s3: 7.5, s4: 11, s5: 18, s6: 24.5, s7: 29, s8: 34, s9: 40, end: 48 };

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

// ---- the cast (made up for the trailer) ----------------------------------------
const PEOPLE = [
  ['maya.exe', 'Botanist'], ['orbit_kai', 'Pilot'], ['zara.wav', 'DJ'], ['dex_07', 'Mechanic'],
  ['luna.png', 'Medic'], ['rex.dev', 'Engineer'], ['juno_z', 'Chef'], ['nico.jpg', 'Astronomer'],
  ['iris_88', 'Geologist'], ['theo.moon', 'Barber'], ['sana.ok', 'Radio operator'], ['vega_2049', 'Security'],
  ['pix.ana', 'Artist'], ['ozzy__', 'Potato farmer'], ['remy.ok', 'Philosopher'], ['tess_99', 'Teacher'],
  ['kai.dev', 'Welder'], ['mira_x', 'Poet'], ['leo.wav', 'Plumber'], ['yuki_z', 'Cat sitter'],
  ['omar.png', 'Rover driver'], ['eli_07', 'Baker'], ['ivo.exe', 'Janitor'], ['sol_88', 'Space lawyer'],
];

// ---- colony state over time ---------------------------------------------------
function stateAt(t) {
  const s = { followers: 0, oxygen: 100, nCol: 0, ranked: false, pods: false, apts: false, podsLit: 0, aptsLit: 0, beacon: 0 };
  s.oxygen = Math.round(100 - 20 * E.io(prog(t, 8.3, 10.6)));
  if (t >= T.s6 + 2.1) s.oxygen = 85;
  s.followers = Math.min(20, Math.floor(20 * Math.pow(prog(t, 11.8, 16.0), 1.5)));
  if (t >= T.s7) s.followers = 46;
  if (t >= 18.6) s.nCol = Math.min(8, 1 + Math.floor((t - 18.6) / 0.4));
  if (t >= T.s7) { s.nCol = PEOPLE.length; s.ranked = true; s.pods = true; }
  if (t >= T.s7 + 0.7) s.podsLit = clamp(1 + Math.floor((t - T.s7 - 0.7) / 0.18), 0, 10);
  if (t >= T.s7 + 2.6) s.apts = true;
  if (t >= T.s7 + 2.8) s.aptsLit = clamp(1 + Math.floor((t - T.s7 - 2.8) / 0.26), 0, 4);
  s.beacon = Math.min(20, Math.floor(20 * Math.pow(prog(t, T.s8 + 0.9, T.s8 + 4.3), 1.25)));
  return s;
}

function dataFor(s) {
  const colonists = [{ handle: 'founder', role: 'Commander', joined: 0, founder: true, points: { week: 0, all: 0 } }];
  for (let i = 0; i < s.nCol; i++) {
    const [handle, role] = PEOPLE[i];
    colonists.push({ handle, role, joined: i < 8 ? 1 : 2, points: s.ranked ? { week: 60 - i * 2, all: 120 - i * 4 } : { week: 0, all: 0 } });
  }
  return {
    name: 'Moon Colony', handle: 'mooncolony', day: 1,
    stats: { followers: s.followers, shares: 0 },
    oxygen: { level: s.oxygen, dailyDrop: 5 },
    rules: { podsUnlockAt: s.pods ? 1 : 999, apartmentsUnlockDay: s.apts ? 0 : 999 },
    colonists, shops: [],
  };
}

// ---- effects -------------------------------------------------------------------
const fx = [];
const shakes = [];
const flashes = [];
let curKey = null, prevS = null, S = null;

function panelRect(p) {
  const nt = world.dormTop - 4 - L.MOD_H;
  const col = p % 10, row = 1 - Math.floor(p / 10);
  return { x: L.DORM_X + col * 20, y: nt + row * 22, w: 20, h: 22 };
}

function sync(t) {
  const s = stateAt(t);
  const key = JSON.stringify(s);
  if (key === curKey) return s;
  // panel positions must be measured before the module completes
  const panelEvents = [];
  if (prevS && s.followers > prevS.followers && prevS.followers < 20) {
    for (let f = prevS.followers; f < Math.min(20, s.followers); f++) if (f < 19) panelEvents.push(panelRect(f));
  }
  const m = buildModel(dataFor(s));
  m.beacon = s.beacon;
  for (const c of m.cols) {
    if (c.home?.kind === 'pod' && c.home.idx >= s.podsLit) c.home = null;
    if (c.home?.kind === 'apt' && c.home.idx >= s.aptsLit) c.home = null;
  }
  world.build(m);
  if (prevS) {
    panelEvents.forEach((r) => fx.push({ kind: 'flash', t, ...r, col: '#ffffff', dur: 0.35 }));
    if (prevS.followers < 20 && s.followers >= 20 && t < T.s7) {
      const { yT } = world.modY(1);
      fx.push({ kind: 'flash', t, x: L.DORM_X, y: yT, w: L.DORM_W, h: L.MOD_H, col: '#ffffff', dur: 0.5 });
      shakes.push({ t, amp: 14 });
      flashes.push({ t, a: 0.22, dur: 0.35, col: '#ffffff' });
    }
    if (s.nCol > prevS.nCol && t < T.s7) {
      for (let i = prevS.nCol; i < s.nCol; i++) {
        const c = m.cols.find((cc) => cc.handle === PEOPLE[i][0]);
        const a = c && world.findActor(c);
        if (a) fx.push({ kind: 'puff', t, x: a.x + 2, y: a.y - 5, col: GREEN });
      }
    }
    if (s.podsLit > prevS.podsLit) {
      for (let k = prevS.podsLit; k < s.podsLit; k++) { const p = world.podPos(k); fx.push({ kind: 'puff', t, x: p.x + 14, y: p.base - 13, col: YEL }); }
    }
    if (s.aptsLit > prevS.aptsLit) {
      for (let k = prevS.aptsLit; k < s.aptsLit; k++) { const r = world.aptRect(k); fx.push({ kind: 'flash', t, x: r.x + 3, y: r.yT + 3, w: r.w - 6, h: L.APT_H - 7, col: '#ffd76a', dur: 0.4 }); }
    }
    if (s.beacon > prevS.beacon) {
      for (let k = prevS.beacon; k < s.beacon; k++) {
        const g = world.beaconGeom(k);
        fx.push({ kind: 'flash', t, x: L.BEACON_X - 14, y: g.yt, w: 29, h: L.SEG_H, col: CYAN, dur: 0.3 });
      }
      if (s.beacon >= 20) { shakes.push({ t, amp: 20 }); flashes.push({ t, a: 0.6, dur: 0.6, col: '#dff8ff' }); }
    }
    if (s.oxygen > prevS.oxygen) {
      fx.push({ kind: 'flash', t, x: L.TANK_X, y: world.tankTop, w: 14, h: 70, col: CYAN, dur: 0.6 });
      fx.push({ kind: 'puff', t, x: L.TANK_X + 7, y: world.tankTop + 10, col: CYAN });
      flashes.push({ t, a: 0.12, dur: 0.3, col: CYAN });
    }
  }
  curKey = key; prevS = s;
  return s;
}

function px(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }

// Things drawn into the pixel world itself (so they scale like the art).
function drawWorldExtras(t) {
  const c = world.bctx;
  // ghost "you" in an empty bunk of the new module
  if (t >= 21.3 && t < 24.6) {
    const { yB } = world.modY(1);
    const x = L.DORM_X + 118, y = yB - 4;
    const a = (0.35 + 0.25 * Math.sin(t * 7)) * prog(t, 21.3, 21.6) * (1 - prog(t, 24.3, 24.6));
    c.globalAlpha = a;
    px(c, x + 1, y - 9, 3, 3, '#ffffff');
    px(c, x, y - 6, 5, 4, '#ffffff');
    px(c, x + 1, y - 2, 1, 2, '#ffffff'); px(c, x + 3, y - 2, 1, 2, '#ffffff');
    c.globalAlpha = 1;
  }
  // oxygen canister on a parachute
  const c0 = T.s6 + 0.35, c1 = T.s6 + 2.1;
  if (t >= c0 && t < c1 + 0.5) {
    const k = prog(t, c0, c1);
    const tx = L.TANK_X + 7, ty = world.tankTop - 3;
    const y = lerp(ty - 210, ty, 1 - Math.pow(1 - k, 1.6));
    const x = tx + Math.sin(k * 9) * 5 * (1 - k);
    const chute = t < c1 ? 1 : 1 - prog(t, c1, c1 + 0.5);
    if (chute > 0) {
      c.globalAlpha = chute;
      const cy = y - 24 - (t >= c1 ? prog(t, c1, c1 + 0.5) * 6 : 0);
      for (let dy = 0; dy <= 8; dy++) {
        const hw = Math.round(Math.sqrt(64 - dy * dy) * 1.3);
        for (let dx = -hw; dx <= hw; dx++) px(c, x + dx, cy - dy, 1, 1, Math.floor((dx + 20) / 4) % 2 ? '#ffffff' : '#ff9a3c');
      }
      c.fillStyle = '#b6c0d3';
      for (const sx of [-10, -4, 4, 10]) {
        const n = 14;
        for (let i = 0; i <= n; i++) px(c, lerp(x + sx, x + (sx > 0 ? 2 : -2), i / n), lerp(cy, y - 10, i / n), 1, 1, '#b6c0d3');
      }
      c.globalAlpha = 1;
    }
    if (t < c1) {
      px(c, x - 3, y - 10, 7, 10, '#4de1ff');
      px(c, x - 3, y - 10, 7, 1, '#e6ebf3');
      px(c, x - 3, y - 6, 7, 2, '#ffffff');
      px(c, x - 2, y - 9, 1, 8, '#a6f2ff');
      px(c, x - 1, y - 12, 3, 2, '#7f8aa2');
    }
  }
  // the Beacon's signal: a glowing beam with pulses travelling up to the sky
  if (S && S.beacon >= 20) {
    const bx = L.BEACON_X, top = world.beaconTop - 12;
    const on = prog(t, T.s8 + 4.3, T.s8 + 4.6);
    const glow = (0.55 + 0.25 * Math.sin(t * 12)) * on;
    c.globalAlpha = glow * 0.35; px(c, bx - 2, 0, 5, top, CYAN);
    c.globalAlpha = glow; px(c, bx - 1, 0, 3, top, '#a6f2ff');
    c.globalAlpha = on; px(c, bx, 0, 1, top, '#ffffff');
    for (let r = 0; r < 4; r++) {
      const ph = ((t * 0.9 + r / 4) % 1);
      const y = top - ph * top;
      c.globalAlpha = on * (1 - ph);
      px(c, bx - 4, y, 9, 2, '#ffffff');
    }
    c.globalAlpha = 1;
  }
  // flashes and puffs
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i];
    const age = t - f.t;
    const dur = f.dur || 0.45;
    if (age > dur) { fx.splice(i, 1); continue; }
    const k = age / dur;
    if (f.kind === 'flash') {
      c.globalAlpha = (1 - k) * 0.85;
      px(c, f.x, f.y, f.w, f.h, f.col);
      c.globalAlpha = 1;
    } else if (f.kind === 'puff') {
      c.globalAlpha = 1 - k;
      for (let j = 0; j < 10; j++) {
        const ang = (j / 10) * Math.PI * 2;
        const r = 2 + E.out(k) * 9;
        px(c, f.x + Math.cos(ang) * r, f.y + Math.sin(ang) * r * 0.8, 1, 1, f.col);
      }
      c.globalAlpha = 1;
    }
  }
}

// ---- camera --------------------------------------------------------------------
const C = (x, wy, sy, z) => ({ x, y: wy - (sy - OH / 2) / z, z });
const G = () => world.G;
const KF = [
  [0.0, () => C(world.earth.x, world.earth.y, 1080, 7.5)],
  [1.5, () => C(world.earth.x - 8, world.earth.y, 1110, 6.9), 'lin'],
  [2.5, () => C(690, G(), 1450, 1.6), 'io'],
  [3.0, () => C(660, G(), 1460, 1.75), 'lin'],
  [4.1, () => C(408, G() - 22, 1340, 3.9), 'io5'],
  [5.3, () => C(402, G() - 22, 1360, 6.2), 'io'],
  [7.4, () => C(418, G() - 22, 1350, 6.5), 'lin'],
  [8.1, () => C(298, G() - 35, 1330, 6.8), 'io'],
  [10.9, () => C(298, G() - 35, 1310, 7.3), 'lin'],
  [11.7, () => C(410, G() - 66, 1240, 5.0), 'io'],
  [15.9, () => C(410, G() - 68, 1230, 5.2), 'lin'],
  [16.8, () => C(410, G() - 92, 1230, 5.0), 'io'],
  [18.0, () => C(410, G() - 92, 1230, 5.0), 'lin'],
  [18.7, () => C(410, G() - 44, 1300, 5.2), 'io'],
  [24.3, () => C(412, G() - 44, 1290, 5.4), 'lin'],
  [25.0, () => C(298, G() - 80, 1240, 5.2), 'io5'],
  [28.8, () => C(298, G() - 70, 1270, 5.7), 'lin'],
  [29.6, () => C(612, G() - 24, 1400, 4.0), 'io5'],
  [33.7, () => C(1000, G() - 44, 1400, 4.0), 'io'],
  [34.6, () => C(108, G() - 30, 1460, 5.0), 'io5'],
  [38.3, () => C(108, world.beaconTop, 1180, 5.0), 'io'],
  [39.9, () => C(230, G() - 250, 1150, 2.2), 'io'],
  [42.2, () => C(560, G() - 20, 1430, 1.08), 'io'],
  [48.0, () => C(560, G() - 20, 1430, 1.15), 'lin'],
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
  const a = clamp((t - 4.2) / 0.4) * (1 - prog(t, T.s9, T.s9 + 0.4));
  if (a <= 0) return;
  ctx.save();
  ctx.globalAlpha = a;
  // left: name + day
  box(48, 150, 380, 74);
  ctx.font = PIX(700, 36); ctx.textBaseline = 'middle';
  ctx.fillStyle = YEL; ctx.fillText('MOON COLONY', 70, 187);
  ctx.font = SANS(700, 22); ctx.fillStyle = CYAN; ctx.fillText('● DAY 0', 330, 189);
  // right: oxygen meter
  const ox = OW - 48 - 330;
  box(ox, 150, 330, 74);
  ctx.font = PIX(700, 30); ctx.fillStyle = '#a3abd3'; ctx.fillText('O2', ox + 20, 187);
  const col = s.oxygen > 50 ? CYAN : s.oxygen > 25 ? '#ffcf3d' : '#ff4d5e';
  ctx.fillStyle = '#05060f'; ctx.fillRect(ox + 70, 175, 160, 24);
  ctx.fillStyle = col; ctx.fillRect(ox + 72, 177, 156 * s.oxygen / 100, 20);
  ctx.font = PIX(700, 32); ctx.fillStyle = col; ctx.fillText(`${s.oxygen}%`, ox + 242, 188);
  // beacon progress under it
  box(ox, 236, 330, 54);
  ctx.font = SANS(700, 20); ctx.fillStyle = '#a3abd3'; ctx.fillText('BEACON', ox + 20, 264);
  for (let i = 0; i < 20; i++) {
    ctx.fillStyle = i < s.beacon ? CYAN : '#1d2240';
    ctx.fillRect(ox + 128 + i * 9.6, 254, 7, 20);
  }
  ctx.restore();
}

function bubble(t, s) {
  const t0 = 18.85, t1 = 20.6;
  if (t < t0 || t > t1 + 0.2 || s.nCol < 1) return;
  const c = { handle: PEOPLE[0][0] };
  const a = world.actors.find((aa) => aa.c.handle === c.handle);
  if (!a) return;
  const p = toScreen(a.x + 2.5, a.y - 10);
  const k = E.back(clamp((t - t0) / 0.25));
  const alpha = 1 - prog(t, t1, t1 + 0.2);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = PIX(700, 54);
  const w = Math.ceil(ctx.measureText('Maya · Botanist').width) + 60, h = 150;
  const bx = clamp(p.x - 140, 40, OW - 40 - w), by = p.y - 120 - h;
  ctx.translate(bx + w / 2, by + h);
  ctx.scale(k, k);
  ctx.translate(-(bx + w / 2), -(by + h));
  ctx.fillStyle = '#000'; ctx.fillRect(bx + 7, by + 7, w, h);
  ctx.fillStyle = '#f4f6fb'; ctx.fillRect(bx, by, w, h);
  ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.strokeRect(bx + 2.5, by + 2.5, w - 5, h - 5);
  // pixel tail toward the colonist
  const tx = clamp(p.x, bx + 30, bx + w - 30);
  for (let i = 0; i < 6; i++) { ctx.fillStyle = INK; ctx.fillRect(tx - 16 + i * 4 - 4, by + h + i * 8 - 2, 36 - i * 8 + 8, 10); ctx.fillStyle = '#f4f6fb'; ctx.fillRect(tx - 16 + i * 4, by + h + i * 8 - 4, 36 - i * 8, 8); }
  ctx.textBaseline = 'middle';
  ctx.font = SANS(700, 26); ctx.fillStyle = '#5b6390'; ctx.fillText('@maya.exe commented', bx + 26, by + 42);
  ctx.font = PIX(700, 54); ctx.fillStyle = INK; ctx.fillText('Maya · Botanist', bx + 28, by + 100);
  ctx.restore();
}

function worldTags(t, s) {
  // founder
  if (t >= 4.7 && t < 7.5) {
    const f = world.actors.find((a) => a.c.founder);
    if (f) { const p = toScreen(f.x + 2.5, f.y - 10); tagAt('ME · FOUNDER', p.x, p.y - 44, { bg: YEL, color: INK, size: 32, a: clamp((t - 4.7) / 0.2) * (1 - prog(t, 7.3, 7.5)) }); }
  }
  // oxygen tag on the tank
  const o2a = Math.max(clamp((t - 8.0) / 0.2) * (1 - prog(t, 10.9, 11.1)), clamp((t - 25.0) / 0.2) * (1 - prog(t, 28.8, 29.0)));
  if (o2a > 0) {
    const p = toScreen(L.TANK_X + 7, world.tankTop);
    const col = s.oxygen > 50 ? CYAN : s.oxygen > 25 ? '#ffcf3d' : '#ff4d5e';
    tagAt(`O2 ${s.oxygen}%`, p.x, p.y - 50, { size: 40, color: col, border: col, a: o2a });
  }
  // panel counter
  if (t >= 11.9 && t < 16.2) {
    const p = toScreen(L.DORM_X + L.DORM_W / 2, world.dormTop - 4 - L.MOD_H);
    tagAt(`PANELS ${Math.min(20, s.followers)} / 20`, p.x, p.y - 70, { size: 38, color: YEL, border: YEL, a: clamp((t - 11.9) / 0.2) * (1 - prog(t, 16.0, 16.2)) });
  }
  // new arrivals
  if (t >= 18.6 && t < 24.6) {
    const a0 = 1 - prog(t, 24.3, 24.6);
    for (let i = 0; i < s.nCol && i < 8; i++) {
      const act = world.actors.find((aa) => aa.c.handle === PEOPLE[i][0]);
      if (!act) continue;
      const p = toScreen(act.x + 2.5, act.y - 10);
      if (t < 20.6 && i === 0) continue; // the speech bubble is on her
      tagAt(`@${PEOPLE[i][0]}`, p.x, p.y - 30 - (act.c.home.slot % 3) * 40, { size: 22, bg: GREEN, color: INK, a: a0 * clamp((t - 18.6 - i * 0.4) / 0.15) });
    }
  }
  // ghost
  if (t >= 21.4 && t < 24.6) {
    const { yB } = world.modY(1);
    const p = toScreen(L.DORM_X + 120.5, yB - 14);
    const pulse = 1 + 0.06 * Math.sin(t * 9);
    tagAt('@YOU?', p.x, p.y - 40 * pulse, { size: 40, bg: YEL, color: INK, a: prog(t, 21.4, 21.6) * (1 - prog(t, 24.3, 24.6)) });
  }
  // pods and apartments
  if (t >= T.s7 + 0.7 && t < T.s8) {
    const a0 = 1 - prog(t, T.s8 - 0.25, T.s8);
    for (const act of world.actors) {
      const h = act.c.home;
      if (!h || (h.kind !== 'pod' && h.kind !== 'apt')) continue;
      const p = toScreen(act.x + 2.5, act.y - 10);
      const lift = h.kind === 'pod' ? 70 + (h.idx % 3) * 44 : 44;
      tagAt('@' + act.c.handle, p.x, p.y - lift, { size: 24, a: a0 });
    }
  }
  // beacon progress
  if (t >= T.s8 + 0.7 && t < T.s8 + 4.6) {
    const p = toScreen(L.BEACON_X + 18, world.beaconTop - 4);
    tagAt(`${s.beacon} / 20`, p.x + 90, p.y, { size: 40, color: CYAN, border: CYAN, a: clamp((t - T.s8 - 0.7) / 0.2) * (1 - prog(t, T.s8 + 4.4, T.s8 + 4.6)) });
  }
}

function texts(t) {
  title("THAT'S *HOME.*", t, 0.25, 1.85, { y: 560, size: 120 });
  title("WE'RE STRANDED\nON THE *MOON.*", t, 2.05, 3.95, { y: 520 });
  kicker('DAY 0', t, 4.4, 7.3, 400);
  title('ONE ROOM.\nONE PERSON.\n*ME.*', t, 4.5, 7.3, { y: 520, size: 100 });
  kicker('OXYGEN', t, 7.9, 10.9, 420);
  title('THE AIR DROPS\n*5%* A DAY', t, 8.0, 10.9, { y: 540 });
  kicker('HOW WE BUILD', t, 11.4, 15.7, 420, YEL);
  title('1 FOLLOW\n= *1 PANEL*', t, 11.5, 15.7, { y: 540, size: 112 });
  title('20 PANELS\n= *A NEW ROOM*', t, 16.1, 17.9, { y: 540 });
  kicker('HOW YOU MOVE IN', t, 18.3, 24.3, 420, GREEN);
  title('COMMENT YOUR\n*NAME + JOB*', t, 18.4, 20.4, { y: 540 });
  title('YOU MOVE IN\n*TOMORROW*', t, 20.65, 24.3, { y: 540 });
  kicker('SHARE = AIR', t, 24.9, 28.8, 420);
  title('10 SHARES\n= *+5% AIR*', t, 25.0, 28.8, { y: 540, size: 112 });
  title('TOP 10 GET\nTHEIR OWN *POD*', t, 29.5, 31.9, { y: 540 });
  title('TOP 4 GET AN\n*APARTMENT*', t, 32.1, 33.9, { y: 540 });
  kicker('THE GOAL', t, 34.5, 37.9, 420, CYAN);
  title('TOGETHER WE\nBUILD THE *BEACON*', t, 34.6, 37.9, { y: 540, size: 98 });
  title('SIGNAL *EARTH.*\n*GO HOME.*', t, 38.4, 39.95, { y: 540, size: 112 });
}

function endCard(t) {
  if (t < T.s9 + 0.5) return;
  title('*MOON*\nCOLONY', t, T.s9 + 0.6, 99, { y: 420, size: 168 });
  const fade = (t0) => clamp((t - t0) / 0.35);
  const rise = (t0) => (1 - E.out(clamp((t - t0) / 0.45))) * 30;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // tagline
  ctx.globalAlpha = fade(T.s9 + 1.4);
  ctx.font = SANS(700, 42);
  ctx.fillStyle = INK; ctx.fillText('Stranded. Building our way home.', OW / 2 + 3, 712 + 3 + rise(T.s9 + 1.4));
  ctx.fillStyle = '#dfe5ff'; ctx.fillText('Stranded. Building our way home.', OW / 2, 712 + rise(T.s9 + 1.4));
  ctx.restore();
  // three steps
  const steps = [['FOLLOW', 'build'], ['COMMENT', 'move in'], ['SHARE', 'add air']];
  steps.forEach(([a, b], i) => {
    const t0 = T.s9 + 2.0 + i * 0.15;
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
  // day 1 + call to action
  title('*DAY 1 STARTS NOW*', t, T.s9 + 2.9, 99, { y: 1010, size: 78 });
  ctx.save();
  ctx.globalAlpha = fade(T.s9 + 3.5);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = SANS(700, 40);
  const cta = 'Comment your name + job to move in ↓';
  ctx.fillStyle = INK; ctx.fillText(cta, OW / 2 + 3, 1090 + 3 + rise(T.s9 + 3.5));
  ctx.fillStyle = '#ffffff'; ctx.fillText(cta, OW / 2, 1090 + rise(T.s9 + 3.5));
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
  bubble(t, s);
  hud(t, s);
  texts(t);
  endCard(t);
  finish(t);
}

window.filmFrames = Math.round(T.end * FPS);
window.stepFrame = (i) => { step(i); return true; };
window.renderFrame = (i) => { step(i); return canvas.toDataURL('image/png'); };
window.filmReady = (async () => {
  await Promise.all([
    document.fonts.load(PIX(700, 100)), document.fonts.load(SANS(700, 40)), document.fonts.load(SANS(600, 40)),
  ]);
  await document.fonts.ready;
  sync(0);
  return true;
})();
