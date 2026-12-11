// Moon Colony reel #2, built like the reference: the result first, a "previously" flashback, then the replay of how it
// happened, with sound effects on every beat. Fully driven by data/colony.json and timeline2.mjs. Max 30 seconds.
import { World, L, PAL, mulberry } from '../js/world.js';
import { buildModel } from '../js/model.js';
import { T, POWER, shieldAt } from './timeline3.mjs';

Math.random = mulberry(20261212); // same video every render

const FPS = 60, OW = 1080, OH = 1920;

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
let DATA = null, P = null;
const fx = [], shakes = [], flashes = [];
let curKey = null, prevS = null, M = null, phase = 'now';

const RED = '#ff5d6c';
let evObj = null;
function sync(t) {
  const ph = t < T.flip ? 'hook' : 'day2';
  const sh = shieldAt(t, DATA);
  if (ph !== phase || !M) {
    phase = ph;
    const d = { ...DATA, event: undefined, oxygen: { ...DATA.oxygen, level: 100 } };
    M = buildModel(d);
    M.beacon = 0;
    world.build(M);
    world.ev = { rocks: [], fx: [], fires: [], next: ph === 'hook' ? 0 : 20000 + t * 1000 + 3500 };
    seen.clear();
  }
  if (ph === 'hook') M.event = { name: 'METEOR SHOWER', state: 'now', pct: 0, daysLeft: 0, outcome: 'wrecked', day: 4 };
  else if (t >= T.storm) M.event = { name: 'METEOR SHOWER', state: 'now', pct: sh.fullPct, daysLeft: 0, outcome: 'damaged', day: 4 };
  else M.event = { name: 'METEOR SHOWER', state: 'incoming', pct: sh.pct, daysLeft: 2, outcome: 'wrecked', day: 4 };
  return { phase: ph, ...sh };
}
const seen = new Set();
function hitShakes(t) {
  const ev = world.ev;
  if (!ev) return;
  const live = (phase === 'hook') || t >= T.storm;
  for (const f of ev.fx) {
    if (seen.has(f)) continue;
    seen.add(f);
    if (live) { shakes.push({ t, amp: f.covered ? 3 : 7 }); if (!f.covered) flashes.push({ t, a: 0.22, dur: 0.18, col: '#ff7a2a' }); }
  }
}

function drawWorldExtras(t) {
  const c = world.bctx;
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i];
    const age = t - f.t, dur = f.dur || 0.45;
    if (age > dur) { fx.splice(i, 1); continue; }
    const k = age / dur;
    if (f.kind === 'puff') {
      c.globalAlpha = 1 - k;
      for (let j = 0; j < 10; j++) { const ang = (j / 10) * Math.PI * 2, r = 2 + E.out(k) * 11; px(c, f.x + Math.cos(ang) * r, f.y + Math.sin(ang) * r * 0.8, 1, 1, f.col); }
      c.globalAlpha = 1;
    }
  }
}
function px(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }

// the alien fight: put the fighter at a crater right when the fight beat starts
let fightQ = null, fought = false;
function pickCrater() {
  const cr = (world.craters || []).filter((q) => q.x > 130 && q.x < 700).sort((a, b) => a.y - b.y);
  return cr[0] || null;
}
function forceFight(t) {
  if (fought || t < T.fight) return;
  const a = world.actors.find((x) => x.fighter);
  fightQ = pickCrater();
  if (!a || !fightQ) { fought = true; return; }
  const h = a.hunt || (a.hunt = { n: 0 });
  h.q = fightQ; h.side = -1; h.state = 'pop'; h.t0 = 20000 + t * 1000;
  a.x = fightQ.x - 22; a.y = Math.min(world.H - 4, fightQ.y + 3); a.dir = 1; a.frame = 0;
  fought = true;
}
// the miner: already digging when the beat starts, so the gem pops out mid-beat
let digQ = null, dug = false;
function forceDig(t) {
  if (dug || t < T.dig) return;
  const a = world.actors.find((x) => x.miner);
  digQ = (world.digSpots || [])[1] || null;
  if (!a || !digQ) { dug = true; return; }
  a.dig = { state: 'dig', t0: 20000 + (t - 1.2) * 1000, gems: 0, q: digQ, side: -1, gem: 2 };
  a.x = digQ.x - 11; a.y = digQ.y + 1; a.dir = 1; a.frame = 0;
  dug = true;
}
// the explorers: both bikes cross the screen
let biked = false;
function forceBikes(t) {
  if (biked || t < T.bike) return;
  world.actors.filter((x) => x.duty === 'biker').forEach((a, i) => {
    a.bikeS = { state: 'ride', t0: 20000 + t * 1000, tx: 300 + i * 20, ty: world.G + 9 + i * 10 };
    a.x = 120 - i * 40; a.y = world.G + 9 + i * 10; a.dir = 1; a.frame = 0;
  });
  biked = true;
}

// ---- camera --------------------------------------------------------------------
const C = (x, wy, sy, z) => ({ x, y: wy - (sy - OH / 2) / z, z });
const G = () => world.G;
const KF = [
  [0.0, () => C(410, G() - 46, 1180, 3.3)],
  [5.4, () => C(410, G() - 46, 1180, 3.9), 'lin'],
  [5.7, () => C(410, G() - 40, 1180, 3.3), 'lin'],
  [9.2, () => C(410, G() - 40, 1180, 3.3), 'lin'],
  [9.7, () => C(410, world.dormTop - 34, 1200, 4.6), 'io'],
  [14.4, () => C(410, world.dormTop - 34, 1200, 4.6), 'lin'],
  [14.9, () => C(500, G() - 26, 1250, 5.0), 'io'],
  [18.1, () => C(500, G() - 26, 1250, 5.2), 'lin'],
  [18.6, () => C(410, G() - 60, 1230, 3.2), 'io'],
  [26.6, () => C(410, G() - 60, 1230, 3.5), 'lin'],
  [27.4, () => C(430, G() - 70, 1260, 1.25), 'io'],
  [30.0, () => C(430, G() - 70, 1260, 1.35), 'lin'],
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
    // the flips are cuts, everything else glides
    const k = (Math.abs(t - T.flip) < 0.04) ? 1 : 0.2;
    cam.x = lerp(cam.x, tg.x, k); cam.y = lerp(cam.y, tg.y, k);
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



function sign(t, t0, t1, small, big, o = {}) {
  if (t < t0 || t > t1 + 0.25) return;
  const k = E.back(clamp((t - t0) / 0.35)), out = prog(t, t1, t1 + 0.25);
  const w = o.w || 520, h = o.h || 190, x = OW / 2 - w / 2, y = o.y || 350;
  ctx.save();
  ctx.globalAlpha = clamp((t - t0) / 0.1) * (1 - out);
  ctx.translate(OW / 2, y + h / 2); ctx.scale(k, k); ctx.translate(-OW / 2, -(y + h / 2));
  ctx.fillStyle = '#000'; ctx.fillRect(x + 8, y + 8, w, h);
  ctx.fillStyle = '#f3ead2'; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#2a2233'; ctx.lineWidth = 6; ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = SANS(700, 28); ctx.letterSpacing = '6px'; ctx.fillStyle = '#7a6a8a'; ctx.fillText(small, OW / 2 + 3, y + 40);
  ctx.letterSpacing = '0px';
  ctx.font = PIX(700, o.size || 78); ctx.fillStyle = o.col || '#2a1b3a'; ctx.fillText(big, OW / 2, y + h * 0.66);
  ctx.restore();
}

// lower-third captions, like the reference
function caption(str, t, t0, t1) {
  title(str, t, t0, t1, { y: 1560, size: 60 });
}

function hud(t, s) {
  const a = clamp((t - 0.3) / 0.4) * (1 - prog(t, T.card, T.card + 0.4));
  if (a <= 0) return;
  const hook = s.phase === 'hook';
  ctx.save();
  ctx.globalAlpha = a;
  box(48, 150, 380, 74, hook ? { border: RED } : {});
  ctx.font = PIX(700, 36); ctx.textBaseline = 'middle';
  ctx.fillStyle = YEL; ctx.fillText('MOON COLONY', 70, 187);
  ctx.font = SANS(700, 22); ctx.fillStyle = hook ? RED : CYAN; ctx.fillText(hook ? '● DAY 4' : '● DAY 2', 330, 189);
  const ox = OW - 48 - 330;
  box(ox, 150, 330, 74, { border: s.pct >= 100 ? CYAN : '#5b2a35' });
  ctx.font = SANS(700, 22); ctx.fillStyle = '#a3abd3'; ctx.fillText('SHIELD', ox + 18, 187);
  ctx.fillStyle = '#05060f'; ctx.fillRect(ox + 110, 175, 120, 24);
  ctx.fillStyle = s.pct >= 60 ? CYAN : RED; ctx.fillRect(ox + 112, 177, Math.round(116 * s.pct / 100), 20);
  ctx.font = PIX(700, 32); ctx.fillStyle = s.pct >= 60 ? CYAN : RED; ctx.fillText(s.pct + '%', ox + 242, 188);
  box(ox, 236, 330, 54);
  ctx.font = SANS(700, 20); ctx.fillStyle = '#a3abd3'; ctx.fillText('FOLLOWERS', ox + 20, 264);
  ctx.font = PIX(700, 30); ctx.fillStyle = YEL; ctx.fillText(String(DATA.stats.followers), ox + 190, 262);
  box(48, 236, 380, 54);
  ctx.font = SANS(700, 20); ctx.fillStyle = '#a3abd3'; ctx.fillText('COLONISTS', 70, 264);
  ctx.font = PIX(700, 30); ctx.fillStyle = GREEN; ctx.fillText(String(DATA.colonists.filter((c) => !c.founder).length), 250, 262);
  ctx.restore();
}

// the big power meter while the shield charges
function meter(t, s) {
  if (t < T.charge0 - 0.2 || t > T.storm + 0.2) return;
  const a = clamp((t - (T.charge0 - 0.2)) / 0.3) * (1 - prog(t, T.storm, T.storm + 0.2));
  ctx.save(); ctx.globalAlpha = a;
  box(120, 330, 840, 130, { border: s.pct >= 60 ? CYAN : '#7a2a38' });
  ctx.font = SANS(700, 26); ctx.fillStyle = '#a3abd3'; ctx.textBaseline = 'middle';
  ctx.fillText('SHIELD POWER', 150, 362);
  ctx.textAlign = 'right'; ctx.fillStyle = '#fff'; ctx.fillText(`${s.power} / ${POWER.goal}`, 930, 362); ctx.textAlign = 'left';
  ctx.fillStyle = '#05060f'; ctx.fillRect(150, 390, 780, 44);
  ctx.fillStyle = RED; ctx.fillRect(154, 394, Math.round(772 * Math.min(1, s.power / POWER.goal)), 36);
  ctx.fillStyle = YEL; ctx.fillRect(150 + 780 - 6, 384, 6, 56);
  ctx.restore();
}

// big, readable meteors for the hook and the storm: they streak in from the top right, explode on the roof, and leave fires
function rnd(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
function meteorFX(t, t0, t1, period, gapOnly) {
  if (t < t0 || t > t1 + 1.5) return;
  const n0 = Math.floor(t0 / period);
  ctx.save();
  for (let n = n0; n * period < Math.min(t, t1) + 0.01; n++) {
    const ts = n * period; if (ts < t0) continue;
    const r1 = rnd(n), r2 = rnd(n + 50);
    const wx = gapOnly ? L.DORM_X + 70 + r1 * 60 : L.DORM_X - 10 + r1 * (L.DORM_W + 20);
    const wy = gapOnly ? world.dormTop - 8 + r2 * 10 : world.dormTop - 4 + r2 * (world.G - world.dormTop - 10);
    const hit = toScreen(wx, wy);
    const age = t - ts, fall = 0.42;
    if (age < fall) {
      const k = age / fall, dx = 420, dy = 760;
      const x = hit.x + dx * (1 - k), y = hit.y - dy * (1 - k);
      const g = ctx.createLinearGradient(x, y, x + dx * 0.35, y - dy * 0.35);
      g.addColorStop(0, 'rgba(255,240,170,1)'); g.addColorStop(0.3, 'rgba(255,150,50,0.8)'); g.addColorStop(1, 'rgba(255,60,40,0)');
      ctx.strokeStyle = g; ctx.lineWidth = 16; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx * 0.35, y - dy * 0.35); ctx.stroke();
      ctx.fillStyle = '#fff6c8'; ctx.fillRect(x - 9, y - 9, 18, 18);
    } else {
      const k = (age - fall) / 0.5;
      if (k < 1) {
        const r = 30 + 110 * E.out(k);
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = '#ff7a2a'; ctx.beginPath(); ctx.arc(hit.x, hit.y, r, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffd23d'; ctx.beginPath(); ctx.arc(hit.x, hit.y, r * 0.62, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff6c8'; ctx.beginPath(); ctx.arc(hit.x, hit.y, r * 0.3, 0, 7); ctx.fill();
        ctx.globalAlpha = 1;
      }
      // what is left: a fire and smoke
      const fl = Math.floor(t * 12 + n) % 3;
      const fh = 26 + fl * 8;
      ctx.fillStyle = '#ff7a2a'; ctx.fillRect(hit.x - 14, hit.y - fh, 28, fh);
      ctx.fillStyle = '#ffd23d'; ctx.fillRect(hit.x - 7, hit.y - fh * 0.6, 14, fh * 0.6);
      for (let q = 0; q < 3; q++) { const ph = ((t * 0.9 + q * 0.33 + r1) % 1); ctx.globalAlpha = 0.5 * (1 - ph); ctx.fillStyle = '#4a4d5e'; ctx.fillRect(hit.x - 16 + q * 10 + Math.sin(t * 3 + q) * 6, hit.y - fh - ph * 150, 26, 26); }
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}

function actorOf(c) { return c && world.findActor(c); }

function texts(t) {
  // 1 · the hook: it all burns
  kicker('DAY 4', t, 0.3, 5.3, 420, RED);
  title('METEOR\nSHOWER', t, 0.35, 2.5, { y: 560, size: 150 });
  title('ALL *GONE*', t, 2.7, 5.3, { y: 600, size: 190 });
  caption('THE METEORS *HIT*.', t, 0.5, 2.5);
  caption('EVERYTHING WE BUILT... *GONE*.', t, 2.7, 5.4);
  // 2 · two days earlier
  sign(t, 5.75, 7.6, 'TWO DAYS EARLIER', 'DAY 2', { w: 640 });
  caption('BUT IT HASN\'T *HAPPENED* YET.', t, 5.85, 9.3);
  // 3 · Mir spots it
  sign(t, T.mir + 0.1, 12.4, 'SPACE SCIENTIST', 'MIR SHAHBAZ', { w: 760, size: 64, y: 330, h: 170 });
  caption('MIR SPOTTED A *METEOR SHOWER*.', t, T.mir + 0.2, 12.5);
  title('IT HITS ON\nDAY *4*', t, 12.6, 14.45, { y: 480, size: 120 });
  caption('HEADED STRAIGHT FOR *US*.', t, 12.7, 14.5);
  // 4 · Aiman
  sign(t, T.aiman + 0.1, 16.6, 'SHIELD GENERATOR', 'AIMAN', { w: 700, size: 70, y: 330, h: 170 });
  caption('AIMAN CAN BUILD A *SHIELD*.', t, T.aiman + 0.2, 16.6);
  caption('BUT IT RUNS ON *POWER*.', t, 16.75, 18.2);
  // 5 · charge it
  kicker('1 FOLLOW = 1 POWER', t, 18.4, 20.2, 540, YEL);
  kicker('1 SHARE = 3 POWER', t, 20.2, 22.0, 540, CYAN);
  caption('*YOU* CHARGE IT.', t, 18.4, 22.0);
  // 6 · not enough
  title(`${shieldAt(99, DATA).fullPct}%`, t, T.nope, 24.2, { y: 580, size: 230 });
  title('NOT *ENOUGH*', t, T.nope + 0.2, 24.2, { y: 760, size: 100 });
  caption('THE *GAP* LETS THE ROCKS IN.', t, T.storm, T.card - 0.1);
  kicker('200 POWER BY DAY 4', t, T.storm + 0.1, T.card - 0.1, 540, RED);
}

function endCard(t) {
  const T0 = T.card;
  if (t < T0 + 0.1) return;
  title('*SAVE*\nTHE COLONY', t, T0 + 0.15, 99, { y: 440, size: 140 });
  title('1 FOLLOW = *1* POWER\n1 SHARE = *3* POWER', t, T0 + 0.7, 99, { y: 760, size: 70 });
  ctx.save();
  ctx.globalAlpha = clamp((t - (T0 + 1.5)) / 0.3);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = SANS(700, 38);
  ctx.fillStyle = INK; ctx.fillText('Comment your name + job to move in', OW / 2 + 3, 960 + 3);
  ctx.fillStyle = '#ffffff'; ctx.fillText('Comment your name + job to move in', OW / 2, 960);
  box(OW / 2 - 290, 1020, 580, 80, { bg: YEL, border: INK });
  ctx.font = SANS(700, 44); ctx.fillStyle = INK; ctx.fillText('FOLLOW @mooncolony1', OW / 2, 1062);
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
  const fadeIn = 1 - clamp(t / 0.4);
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
  if (Math.abs(t - T.flip) < 1 / FPS / 2 + 1e-6) flashes.push({ t, a: 0.9, dur: 0.3, col: '#ffffff' });
  world.frame(20000 + t * 1000, 1000 / FPS);
  hitShakes(t);
  drawWorldExtras(t);
  const cv = updateCam(t);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#04050d';
  ctx.fillRect(0, 0, OW, OH);
  ctx.filter = 'none';
  blit(cv);
  ctx.filter = 'none';
  if (s.phase === 'hook') { meteorFX(t, 0.15, 5.4, 0.2, false); ctx.fillStyle = `rgba(255,40,30,${0.07 + 0.05 * Math.sin(t * 9)})`; ctx.fillRect(0, 0, OW, OH); }
  else meteorFX(t, T.storm, T.card + 0.8, 0.32, true);
  hud(t, s); meter(t, s);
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
