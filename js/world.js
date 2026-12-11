// Pixel renderer for the colony. Everything is drawn into a low-res buffer
// (1 unit = 1 pixel) which app.js scales up with smoothing off.

export const PAL = {
  space: ['#04050d', '#080a1d', '#0e1130', '#151a45', '#1e2457'],
  star: '#ffffff', star2: '#aebcff', star3: '#ffd98a',
  g0: '#2e2e3a', g1: '#41414f', g2: '#575765', g3: '#6f6f7d', g4: '#8b8b98', g5: '#adadb9',
  far0: '#24253a', far1: '#30324a',
  m0: '#1a1e29', m1: '#2f3546', m2: '#4f5970', m3: '#7f8aa2', m4: '#b6c0d3', m5: '#e6ebf3',
  wall0: '#151829', wall1: '#1d2240', wall2: '#262d55',
  lamp: '#ffd76a', lampDim: '#a8843a',
  o2: '#4de1ff', o2d: '#1e8fb0', warn: '#ffcf3d', red: '#ff4d5e', redD: '#7a1f2c',
  orange: '#ff9a3c', orangeD: '#b8601d', green: '#5bd46a', greenD: '#2d8a3e',
  gold: '#e4b14a', goldD: '#9c7425', white: '#f4f6fb', wood: '#7a4b2a', purple: '#c77dff',
  ocean: '#2f6fe0', oceanD: '#1b3f8f', land: '#46b85a', landD: '#2b7a3c', cloud: '#eef3ff',
  night: '#0b1633', city: '#ffd76a', atmo: '#8fc0ff',
};

const SKIN = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#5c3a21'];
const HAIR = ['#2b1d0e', '#6b3e1e', '#e6c35c', '#b23a2a', '#141414', '#d9d9d9', '#7b4bd6', '#3fbf9f', '#ff7eb6'];
const SUIT = ['#ff9a3c', '#4da3ff', '#5bd46a', '#ff5e7a', '#ffd23d', '#b48cff', '#42e3d0', '#e8e8f0'];
const BLANKET = ['#4da3ff', '#ff5e7a', '#5bd46a', '#ffd23d', '#b48cff', '#ff9a3c'];

// Layout (world pixels)
export const L = {
  W: 1130, MOD_H: 44, SEG_H: 16, BUNKS: 8,
  DORM_X: 310, DORM_W: 200,
  BEACON_X: 105, DEPOT_X: 150, CAMP_X: 228, TANK_X: 290,
  PODS_X: 548, POD_GAP: 40, APT_X: 965, APT_W: 140, APT_H: 42,
};

const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

export function mulberry(a) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function strHash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function ihash(a, b, seed) {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(seed, 1442695041)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function vnoise(x, y, seed = 1) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = ihash(xi, yi, seed), b = ihash(xi + 1, yi, seed);
  const c = ihash(xi, yi + 1, seed), d = ihash(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function rgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// ---- tiny drawing helpers -------------------------------------------------
function R(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
function P(c, x, y, col) { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), 1, 1); }

function line(c, x0, y0, x1, y1, col, pattern) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, i = 0;
  c.fillStyle = col;
  for (;;) {
    if (!pattern || pattern(i)) c.fillRect(x0, y0, 1, 1);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
    i++;
  }
}

const dots = (i) => i % 4 < 2;

function dashRect(c, x, y, w, h, col) {
  line(c, x, y, x + w - 1, y, col, dots);
  line(c, x, y + h - 1, x + w - 1, y + h - 1, col, dots);
  line(c, x, y, x, y + h - 1, col, dots);
  line(c, x + w - 1, y, x + w - 1, y + h - 1, col, dots);
}

function disc(c, cx, cy, r, col) {
  c.fillStyle = col;
  for (let dy = -r; dy <= r; dy++) {
    const w = Math.floor(Math.sqrt(r * r - dy * dy + r * 0.8));
    c.fillRect(cx - w, cy + dy, w * 2 + 1, 1);
  }
}

// ---- sprites ---------------------------------------------------------------
// A small costume for the job each colonist asked for: a hat, a suit colour and
// something in their hand. Anything we don't recognise just gets a plain suit.
const GEAR = [
  [/it professional|programm|computer|coder/, { suit: '#44d6a0', hat: 'headset' }],
  [/beer|brew/, { suit: '#b8741a', hat: 'strawhat' }],
  [/dome|shield|generator/, { suit: '#4de1ff', hat: 'hard', item: 'wrench' }],
  [/moonbike|explor|scout/, { suit: '#3aa6b8', hat: 'goggles' }],
  [/musk|elon|tesla|cybertruck/, { suit: '#e0e0e8', hat: 'none' }],
  [/rocket/, { suit: '#e8edf5', hat: 'helmet' }],
  [/photo/, { suit: '#6b5a9a', hat: 'beret' }],
  [/chef|cook|baker|kitchen|empanada/, { suit: '#eef1f6', hat: 'toque' }],
  [/captain|commander|pilot|admiral/, { suit: '#27408b', hat: 'cap' }],
  [/armor|guard|security|soldier|police|defen/, { suit: '#4a5064', hat: 'helmet', item: 'shield' }],
  [/repair|fix|mechanic|technician|builder|build|engineer|construct|plumb|weld|solar|electric/, { suit: '#ff8a2a', hat: 'hard', item: 'wrench' }],
  [/mine|miner|dig/, { suit: '#9a6a3a', hat: 'hard', item: 'pick' }],
  [/scien|geolog|astro|lab|research|botan|biolog|chem/, { suit: '#e8edf5', hat: 'goggles' }],
  [/therap|medic|doctor|nurse|health|psych/, { suit: '#35c4a0', hat: 'none', item: 'cross' }],
  [/janitor|clean|sweep|custodian/, { suit: '#3f7fe0', hat: 'capblue', item: 'mop' }],
  [/comm|radio|antenna|signal|\bit\b|network|operator/, { suit: '#8a6cf0', hat: 'headset' }],
  [/artist|paint|design|\bai\b|musician|dj|poet|writer/, { suit: '#ff5d9e', hat: 'beret' }],
  [/seller|market|shop|owner|trader|merchant|store/, { suit: '#b8741a', hat: 'none', item: 'crate' }],
  [/farm|garden|plant/, { suit: '#5bd46a', hat: 'strawhat' }],
];

export function gearFor(role) {
  const r = String(role || '').toLowerCase();
  for (const [re, g] of GEAR) if (re.test(r)) return g;
  return null;
}

export function looksFor(handle, role) {
  const h = strHash(handle || 'x');
  const r = strHash((role || 'colonist').toLowerCase());
  const gear = gearFor(role);
  return {
    skin: SKIN[h % SKIN.length],
    hair: HAIR[(h >>> 4) % HAIR.length],
    suit: gear ? gear.suit : SUIT[r % SUIT.length],
    gear,
  };
}

function drawGear(c, x, t, g, dir) {
  const side = dir > 0 ? x + 8 : x - 1; // hand side (hands sit at t+10)
  const hy = t; // head top
  switch (g.hat) {
    case 'toque': R(c, x + 1, hy - 1, 6, 2, '#ffffff'); R(c, x + 2, hy - 3, 4, 2, '#ffffff'); R(c, x + 3, hy - 4, 2, 1, '#eef1f6'); break;
    case 'cap': R(c, x + 1, hy - 1, 6, 3, '#27408b'); R(c, dir > 0 ? x + 4 : x - 1, hy + 2, 4, 1, '#1b2c63'); P(c, x + 3, hy, '#ffd23d'); P(c, x + 4, hy, '#ffd23d'); break;
    case 'capblue': R(c, x + 1, hy - 1, 6, 3, '#3f7fe0'); R(c, dir > 0 ? x + 4 : x - 1, hy + 2, 4, 1, '#2a5db0'); break;
    case 'helmet': R(c, x + 1, hy - 1, 6, 4, '#8d96a8'); R(c, x + 2, hy - 2, 4, 1, '#8d96a8'); R(c, x + 2, hy + 2, 4, 1, '#2b3550'); P(c, x + 3, hy - 1, '#c8d0de'); break;
    case 'hard': R(c, x + 1, hy - 1, 6, 3, '#ffcf3d'); R(c, x + 2, hy - 2, 4, 1, '#ffcf3d'); R(c, x, hy + 2, 8, 1, '#e0a91c'); P(c, x + 3, hy - 1, '#fff0a0'); break;
    case 'goggles': R(c, x + 1, hy + 2, 6, 1, '#2b3550'); R(c, x + 2, hy + 2, 2, 2, '#6fe3ff'); R(c, x + 5, hy + 2, 2, 2, '#6fe3ff'); break;
    case 'headset': R(c, x + 1, hy - 1, 6, 1, '#1a1f33'); R(c, x, hy + 1, 1, 3, '#1a1f33'); R(c, x + 7, hy + 1, 1, 3, '#1a1f33'); R(c, dir > 0 ? x + 6 : x + 1, hy + 4, 1, 1, '#ff5d6c'); break;
    case 'beret': R(c, x, hy - 1, 7, 2, '#ff5d9e'); R(c, x + 1, hy - 2, 5, 1, '#ff5d9e'); P(c, x + 3, hy - 3, '#ff5d9e'); break;
    case 'strawhat': R(c, x - 1, hy, 10, 1, '#e8c26a'); R(c, x + 1, hy - 2, 6, 2, '#e8c26a'); R(c, x + 1, hy - 1, 6, 1, '#c59a3a'); break;
  }
  switch (g.item) {
    case 'wrench': R(c, side, t + 9, 1, 5, '#b6c0d3'); R(c, side - 1, t + 8, 3, 1, '#7f8aa2'); break;
    case 'pick': R(c, side, t + 7, 1, 7, '#9a6a3a'); R(c, side - 1, t + 6, 3, 1, '#b6c0d3'); P(c, side - 2, t + 7, '#b6c0d3'); P(c, side + 2, t + 7, '#b6c0d3'); break;
    case 'shield': R(c, side - (dir > 0 ? 0 : 1), t + 7, 3, 5, '#b6c0d3'); R(c, side - (dir > 0 ? 0 : 1) + 1, t + 8, 1, 3, '#ffd23d'); break;
    case 'cross': R(c, x + 3, t + 6, 2, 4, '#ffffff'); R(c, x + 2, t + 7, 4, 2, '#ffffff'); break;
    case 'mop': R(c, side, t + 4, 1, 11, '#c9a56a'); R(c, side - (dir > 0 ? 0 : 1), t + 14, 2, 1, '#e6ebf3'); break;
    case 'crate': R(c, side - (dir > 0 ? 0 : 2), t + 9, 3, 3, '#b8741a'); R(c, side - (dir > 0 ? 0 : 2), t + 9, 3, 1, '#e0a24a'); break;
  }
}

function drawPerson(c, x, y, lk, dir, frame, founder) {
  x = Math.round(x); y = Math.round(y);
  const t = y - 15, f = dir > 0 ? 1 : -1;
  const dark = 'rgba(0,0,0,0.28)';
  // head: hair on top and at the back, face turned the way they walk
  R(c, x + 1, t, 6, 2, lk.hair);
  R(c, x + 1, t + 2, 6, 3, lk.skin);
  R(c, f > 0 ? x + 1 : x + 6, t + 2, 1, 2, lk.hair);
  R(c, f > 0 ? x + 3 : x + 2, t + 2, 1, 2, '#15151f');
  R(c, f > 0 ? x + 5 : x + 4, t + 2, 1, 2, '#15151f');
  P(c, f > 0 ? x + 4 : x + 3, t + 4, 'rgba(160,70,60,0.8)');
  // body: suit with arms, collar and a light edge
  R(c, x + 1, t + 5, 6, 6, lk.suit);
  R(c, x, t + 5, 1, 5, lk.suit); R(c, x + 7, t + 5, 1, 5, lk.suit);
  R(c, x, t + 5, 1, 5, dark); R(c, x + 7, t + 5, 1, 5, dark);
  R(c, x + 1, t + 5, 6, 1, 'rgba(255,255,255,0.3)');
  R(c, x + 3, t + 5, 2, 1, '#e8edf5');
  R(c, x + 3, t + 9, 2, 1, dark);
  P(c, x, t + 10, lk.skin); P(c, x + 7, t + 10, lk.skin);
  if (founder) { R(c, x + 2, t + 7, 1, 1, PAL.gold); R(c, x + 5, t + 7, 1, 1, PAL.gold); }
  // legs
  R(c, x + 1, t + 11, 6, 1, PAL.m1);
  if (frame) { R(c, x + 1, t + 12, 2, 3, PAL.m1); R(c, x + 5, t + 12, 2, 3, PAL.m1); R(c, x + 1, t + 14, 2, 1, '#0b0e1a'); R(c, x + 5, t + 14, 2, 1, '#0b0e1a'); }
  else { R(c, x + 2, t + 12, 2, 3, PAL.m1); R(c, x + 4, t + 12, 2, 3, PAL.m1); R(c, x + 2, t + 14, 2, 1, '#0b0e1a'); R(c, x + 4, t + 14, 2, 1, '#0b0e1a'); }
  if (lk.gear) drawGear(c, x, t, lk.gear, dir);
}
// every colonist outside wears the same astro suit, in their own colour
const SUIT_COLORS = ['#e0453a', '#ff8a2a', '#e8c030', '#5bd46a', '#2bb3a0', '#3a8ae0', '#6a5ae0', '#b45ae0', '#ff5d9e', '#c9d2e3', '#8ad6ff', '#a0d44a', '#d4783a', '#e05a8a'];
function suitColor(key) { let h = 7; for (const ch of String(key)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return SUIT_COLORS[h % SUIT_COLORS.length]; }
function shade(hex, k) { const n = parseInt(hex.slice(1), 16); const f = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, '0')).join(''); }
function drawSuited(c, x, y, lk, bob) {
  x = Math.round(x); y = Math.round(y) - bob;
  const t = y - 15;
  // helmet and visor
  R(c, x + 1, t, 6, 1, PAL.m5);
  R(c, x, t + 1, 8, 4, PAL.m5);
  R(c, x + 1, t + 5, 6, 1, PAL.m5);
  R(c, x + 1, t + 1, 6, 4, PAL.o2);
  R(c, x + 1, t + 3, 6, 2, PAL.o2d);
  P(c, x + 2, t + 1, '#d8fbff'); P(c, x + 3, t + 1, '#d8fbff');
  // suit, backpack, chest accent in the job colour
  const body = lk.paint || PAL.m4, dark = lk.paint ? shade(lk.paint, 0.68) : PAL.m3;
  R(c, x, t + 6, 8, 5, body); R(c, x, t + 6, 8, 1, lk.paint ? shade(lk.paint, 1.25) : body);
  R(c, x - 1, t + 6, 1, 4, dark);
  R(c, x + 2, t + 7, 4, 2, lk.paint ? '#f4f1e6' : lk.suit); if (lk.paint) R(c, x + 2, t + 9, 4, 1, lk.suit);
  P(c, x + 6, t + 7, PAL.green);
  if (lk.gear && lk.gear.hat && !lk.noHat) drawGear(c, x, t - 1, { hat: lk.gear.hat }, lk.curDir || 1); // their own hat or cap on top of the helmet
  R(c, x + 1, t + 11, 2, 4 + bob, dark); R(c, x + 5, t + 11, 2, 4 + bob, dark);
  R(c, x + 1, t + 14 + bob, 2, 1, '#0b0e1a'); R(c, x + 5, t + 14 + bob, 2, 1, '#0b0e1a');
}

// ---- jobs: where people spend their day ------------------------------------
// Everyone has a bunk, but the job they asked for decides where you find them:
// the guard patrols outside, the botanist tends a planter, the builder hammers
// at the work site and so on. Jobs we don't recognise just stay home.
const DESK_LINES = ['Writing today\'s caption...', 'Replying to comments...', 'Counting new followers!', 'Checking the oxygen...', 'Planning the next module'];
const THERAPY = ['How are you feeling?', 'Tell me more...', 'Breathe in. Breathe out.', 'You\'re doing great', 'Home is coming'];
const PATIENT = ['Moon dust everywhere...', 'I miss home.', 'Thanks, doc.', 'The bunk is small', 'When is the Beacon?'];
const SMALLTALK = ['Nice day for it', 'Any news from Earth?', 'Beacon soon?', 'Did you eat?', 'Love this place'];
const DUTIES = [
  ['car', /musk|elon|tesla|cybertruck/],
  ['coder', /it professional|programm|computer|coder|developer/],
  ['brew', /beer|brew/],
  ['dome', /dome|shield|generator/],
  ['float', /float|gravity|space scientist/],
  ['biker', /moonbike|explorer|scout|surround/],
  ['rocket', /rocket/],
  ['grower', /food|grower/],
  ['photo', /astrophoto|photograph/],
  ['guard', /armor|guard|security|soldier|police|defen|protect|warrior|fighter/],
  ['farm', /botan|farm|garden|plant|grow/],
  ['chef', /chef|cook|baker|kitchen|empanada/],
  ['comms', /communic|radio|antenna|signal|\bit\b|network|operator/],
  ['miner', /mine|miner|dig/],
  ['janitor', /janitor|clean|sweep|custodian/],
  ['build', /repair|fix|mechanic|technician|builder|build|engineer|construct|plumb|weld|solar|electric/],
];
export function dutyFor(role) {
  const r = String(role || '').toLowerCase();
  for (const [id, re] of DUTIES) if (re.test(r)) return id;
  return null;
}
// where each duty is done: anchor x, which way extra people spread, and patrol range
const STATIONS = {
  guard: { patrol: [L.DORM_X - 6, L.DORM_X + L.DORM_W + 6], roam: true }, // up and down in front of the base
  fighter: { patrol: [L.DORM_X - 36, L.DORM_X + L.DORM_W + 36] },
  janitor: { patrol: [196, 292] },
  farm: { x: 258, step: -13 }, // next to the oxygen tank
  chef: { x: 204, step: -18 },
  comms: { x: 124, step: 16 },
  miner: { x: 404, step: 18, dy: 9 }, // starting spot only: miners roam between dig spots
  build: { x: 332, step: 18, dy: 6 },
  biker: { x: 300, step: 0, dy: 10 },
  dome: { x: 516, step: 0, dy: 15 },
  car: { x: 440, step: 0, dy: 16 },
  coder: { x: 518, step: 0, dy: 15 }, // (Dane works inside, see the actor setup)
  brew: { x: 146, step: 0, dy: 16 },
  float: { x: 330, step: 0, dy: 0 },
  rocket: { x: 770, step: 0, dy: 15 },
  grower: { x: 640, step: 0, dy: 13 },
  photo: { x: 62, step: 0, dy: 14 },
};

function drawRaider(c, x, y, lk, dir, fr) {
  const t = y - 15, f = dir > 0 ? 1 : -1, back = f > 0 ? x - 1 : x + 7;
  R(c, back, t + 5, 2, 5, '#7a5a2a'); R(c, back, t + 5, 2, 1, '#b8955a');          // pack with a bedroll
  R(c, x + 1, t, 6, 2, '#6b3a1e'); R(c, x + 1, t + 2, 6, 3, lk.skin);               // hair, face
  R(c, back + (f > 0 ? 0 : 1), t + 2, 1, 9 + fr, '#6b3a1e');                          // long braid
  R(c, x + 1, t + 1, 6, 1, '#2b3550'); P(c, x + 2, t + 1, '#6fe3ff'); P(c, x + 5, t + 1, '#6fe3ff'); // goggles on the forehead
  R(c, f > 0 ? x + 3 : x + 2, t + 3, 1, 1, '#15151f'); R(c, f > 0 ? x + 5 : x + 4, t + 3, 1, 1, '#15151f');
  R(c, x + 1, t + 5, 6, 3, '#2bb3a0'); R(c, x + 1, t + 5, 6, 1, '#5fe0cd');          // tank top
  R(c, x, t + 5, 1, 5, lk.skin); R(c, x + 7, t + 5, 1, 5, lk.skin); P(c, x, t + 9, '#7a4a2a'); P(c, x + 7, t + 9, '#7a4a2a'); // arms, fingerless gloves
  R(c, x + 1, t + 8, 6, 1, '#5a3a1e');                                                // belt
  R(c, x, t + 9, 1, 3, '#3a2a1a'); R(c, x + 7, t + 9, 1, 3, '#3a2a1a'); P(c, x, t + 9, '#b6c0d3'); P(c, x + 7, t + 9, '#b6c0d3'); // holsters
  R(c, x + 1, t + 9, 6, 2, '#8a6a3a');                                                // shorts
  if (fr) { R(c, x + 1, t + 11, 2, 2, lk.skin); R(c, x + 5, t + 11, 2, 2, lk.skin); R(c, x + 1, t + 13, 2, 2, '#4a3322'); R(c, x + 5, t + 13, 2, 2, '#4a3322'); }
  else { R(c, x + 2, t + 11, 2, 2, lk.skin); R(c, x + 4, t + 11, 2, 2, lk.skin); R(c, x + 2, t + 13, 2, 2, '#4a3322'); R(c, x + 4, t + 13, 2, 2, '#4a3322'); }
}

function drawBike(c, a, t) {
  const x = Math.round(a.x), y = Math.round(a.y), dir = a.dir >= 0 ? 1 : -1;
  const rr = (dx, dy, w, h, col) => R(c, dir > 0 ? x + dx : x + 24 - dx - w, y + dy, w, h, col);
  const pp = (dx, dy, col) => P(c, dir > 0 ? x + dx : x + 23 - dx, y + dy, col);
  const moving = !(a.bikeS && a.bikeS.state === 'scan');
  // dust behind
  if (moving) for (let i = 0; i < 4; i++) { c.globalAlpha = 0.5 - i * 0.1; P(c, dir > 0 ? x - 2 - i * 3 - ((t / 60 | 0) % 2) : x + 26 + i * 3 + ((t / 60 | 0) % 2), y - 1 - (i % 2), '#b8b0a0'); c.globalAlpha = 1; }
  // rider (a suited scientist) sitting low
  drawSuited(c, dir > 0 ? x + 6 : x + 10, y - 4, a.lk, 0);
  // wheels
  const quad = /quad/i.test(a.c.role);
  for (const wx of (quad ? [0, 8, 16] : [1, 16])) {
    rr(wx, -8, 8, 8, '#15182a'); rr(wx + 1, -7, 6, 6, '#2a3350'); rr(wx + 3, -5, 2, 2, '#b6c0d3');
    const sp = moving ? (Math.floor(t / 70) % 2) : 0;
    pp(wx + (sp ? 2 : 5), -7, '#8d96a8'); pp(wx + (sp ? 5 : 2), -2, '#8d96a8');
  }
  // frame, tank, seat, handlebar, lamp
  rr(5, -9, 14, 3, quad ? '#3aa04a' : '#e0b030'); rr(6, -10, 8, 1, quad ? '#6fe08a' : '#ffd23d'); rr(14, -12, 5, 4, '#e0453a'); if (quad) rr(2, -12, 5, 3, '#2b3550'); rr(4, -11, 6, 2, '#2b3550');
  rr(17, -14, 1, 5, '#8d96a8'); rr(16, -15, 4, 1, '#8d96a8');
  pp(22, -11, '#fff2b8'); c.globalAlpha = 0.18; for (let i = 0; i < 9; i++) R(c, dir > 0 ? x + 23 + i : x - i - 1, y - 12 - (i >> 2), 1, 3 + (i >> 1), '#fff2b8'); c.globalAlpha = 1;
  // scanning: little radar waves from the helmet
  if (!moving) { const k = ((t / 300) | 0) % 3; c.globalAlpha = 0.7; for (let i = 0; i <= k; i++) R(c, x + 12 - 4 - i * 3, y - 20 - i, 8 + i * 6, 1, '#4de1ff'); c.globalAlpha = 1; }
}

function drawRocketScene(c, a, t) {
  const x = Math.round(a.x), y = Math.round(a.y), ph = a.rk.ph;
  const px0 = x + 28, base = y;                      // rocket stands 28px to the right of Quandale
  // launch pad
  R(c, px0 - 9, base - 1, 18, 2, '#4a5064'); R(c, px0 - 11, base + 1, 22, 1, '#2b3550');
  // scorch mark after the explosion
  if (ph > 9.3 || ph < 1) { c.globalAlpha = 0.55; R(c, px0 - 12, base + 2, 24, 2, '#15151f'); R(c, px0 - 8, base + 4, 16, 1, '#15151f'); c.globalAlpha = 1; }
  const shake = ph > 5.5 && ph < 8 ? Math.round(Math.sin(t / 30)) : 0;
  const lift = ph > 7.8 && ph < 9.3 ? Math.round(Math.pow((ph - 7.8) / 1.5, 2) * 16) : 0;
  const stages = ph < 5.4 ? Math.floor(ph / 1.0) : 5;       // pieces appear one by one while he builds
  if (ph < 9.3) {
    const rx = px0 + shake, ry = base - lift;
    if (stages >= 1) { R(c, rx - 7, ry - 6, 3, 6, '#e0453a'); R(c, rx + 4, ry - 6, 3, 6, '#e0453a'); R(c, rx - 4, ry - 4, 8, 4, '#c9d2e3'); }   // fins + base
    if (stages >= 2) { R(c, rx - 4, ry - 16, 8, 12, '#eef1f6'); R(c, rx - 4, ry - 16, 1, 12, '#c9d2e3'); R(c, rx + 3, ry - 16, 1, 12, '#aab4c8'); }
    if (stages >= 3) { R(c, rx - 4, ry - 26, 8, 10, '#eef1f6'); R(c, rx - 4, ry - 20, 8, 2, '#e0453a'); R(c, rx - 4, ry - 26, 1, 10, '#c9d2e3'); R(c, rx + 3, ry - 26, 1, 10, '#aab4c8'); }
    if (stages >= 4) { R(c, rx - 3, ry - 29, 6, 3, '#e0453a'); R(c, rx - 2, ry - 31, 4, 2, '#e0453a'); R(c, rx - 1, ry - 33, 2, 2, '#e0453a'); }
    if (stages >= 5) { R(c, rx - 2, ry - 24, 4, 4, '#6fe3ff'); R(c, rx - 2, ry - 24, 4, 1, '#d8fbff'); }
    // sparks while hammering
    if (ph < 5.4 && Math.floor(t / 180) % 2) { P(c, px0 - 9, base - 8 - (stages * 3), '#ffe9a0'); P(c, px0 - 11, base - 6 - (stages * 3), '#ff9a3c'); }
    // ignition flame
    if (ph > 6.4 && ph < 9.3) {
      const big = ph > 7.8 ? 2 : 0, fl = Math.floor(t / 60) % 2;
      R(c, rx - 2, ry, 4, 3 + big * 3 + fl, '#ffd23d'); R(c, rx - 1, ry + 1, 2, 4 + big * 4 + fl, '#ff7a2a');
      if (ph > 7.8) for (let i = 0; i < 6; i++) { c.globalAlpha = 0.6; P(c, rx - 6 + i * 2 + (i % 2), base + 1 + (i % 3), '#b8b0a0'); c.globalAlpha = 1; }
    }
  }
  // the explosion
  if (ph >= 9.3 && ph < 11.6) {
    const e = (ph - 9.3) / 2.3, cx = px0, cy = base - 16;
    const r1 = 4 + e * 18, r2 = 3 + e * 11;
    c.globalAlpha = Math.max(0, 1 - e * 1.1);
    for (let dy = -r1; dy <= r1; dy++) for (let dx = -r1; dx <= r1; dx++) { const dd = Math.hypot(dx, dy); if (dd <= r1) P(c, cx + dx, cy + dy * 0.8, dd < r2 * 0.6 ? '#fff2b8' : dd < r2 ? '#ffd23d' : dd < r1 * 0.8 ? '#ff7a2a' : '#c43a2a'); }
    c.globalAlpha = 1;
    for (let i = 0; i < 14; i++) { const ang = i * 0.9 + 0.4, v = 8 + (i % 4) * 5, tt = e * 1.2; P(c, cx + Math.cos(ang) * v * tt * 2, cy + Math.sin(ang) * v * tt * 2 + 14 * tt * tt * 3, i % 3 ? '#e6ebf3' : '#e0453a'); }  // debris
  }
  if (ph >= 9.7 && ph < 13) { // smoke drifting up
    for (let i = 0; i < 6; i++) { const k = ((t / 400) + i * 0.7) % 4; c.globalAlpha = Math.max(0, 0.5 - k * 0.12); R(c, px0 - 5 + i * 2 + Math.round(Math.sin(t / 500 + i)), base - 4 - k * 6, 3, 2, '#6b6f80'); c.globalAlpha = 1; }
  }
  // Quandale: black with soot after the blast
  const sootK = a.soot || 0;
  const lk = sootK > 0 ? { ...a.lk, skin: sootK > 0.5 ? '#16161c' : '#6b5a52', hair: '#0e0e12', suit: sootK > 0.5 ? '#26262e' : a.lk.suit } : a.lk;
  drawPerson(c, x, y, lk, 1, 0, false);
  if (sootK > 0.5) { const t0 = y - 15; P(c, x + 3, t0 + 2, '#ffffff'); P(c, x + 5, t0 + 2, '#ffffff'); P(c, x + 3, t0 + 3, '#ffffff'); P(c, x + 5, t0 + 3, '#ffffff'); } // white eyes in a black face
  else if (!a.lk.gear) {} // keep gear on normal
  // little tag with the attempt number
  if (ph < 1.6 || ph > 12.4) { /* the bubble carries it */ }
}

function drawGrower(c, a, t) {
  const x = Math.round(a.x), y = Math.round(a.y), px0 = x + 12, k = Math.floor(t / 300) % 2;
  // fenced plot with three rows of crops at different stages
  R(c, px0 - 2, y - 5, 54, 9, '#5a3a24'); R(c, px0 - 2, y - 5, 54, 1, '#7a5230');
  for (let i = 0; i < 9; i++) { R(c, px0 - 2 + i * 6, y - 8, 1, 4, '#c9a56a'); }
  R(c, px0 - 2, y - 8, 54, 1, '#c9a56a'); R(c, px0 - 2, y - 6, 54, 1, '#c9a56a');
  for (let row = 0; row < 2; row++) for (let i = 0; i < 8; i++) {
    const g = 1 + (Math.floor(t / 1500 + i * 0.9 + row * 1.7) % 4), cx = px0 + 2 + i * 6, cy = y - 3 + row * 4;
    R(c, cx, cy - g, 1, g, '#5bd46a'); P(c, cx - 1, cy - g, '#3fa24e'); P(c, cx + 1, cy - g + 1, '#3fa24e');
    if (g >= 4) P(c, cx, cy - g - 1, row ? '#ff5d6c' : '#ffd23d');
  }
  // scarecrow
  R(c, px0 + 56, y - 16, 1, 17, '#9a6a3a'); R(c, px0 + 52, y - 13, 9, 1, '#9a6a3a'); R(c, px0 + 55, y - 19, 3, 3, '#e8c26a'); R(c, px0 + 53, y - 20, 7, 1, '#7a4a2a'); R(c, px0 + 54, y - 12, 5, 4, '#c43a2a');
  // Sibieyo with a hoe
  drawPerson(c, x, y, a.lk, 1, 0, false);
  R(c, x + 9, y - 12 + (k ? 3 : 0), 1, 11 - (k ? 3 : 0), '#9a6a3a'); R(c, x + 9, y - 13 + (k ? 3 : 0), 4, 1, '#b6c0d3');
  if (k) P(c, x + 14, y - 1, '#7a5230');
}

function drawPhotographer(c, a, t) {
  const x = Math.round(a.x), y = Math.round(a.y);
  drawPerson(c, x, y, a.lk, 1, 0, false);
  // tripod with a camera pointing at the sky
  const tx = x + 14;
  R(c, tx, y - 10, 1, 10, '#6b6f80'); line(c, tx, y - 10, tx - 5, y, '#6b6f80'); line(c, tx, y - 10, tx + 5, y, '#6b6f80');
  R(c, tx - 3, y - 16, 7, 5, '#2b3550'); R(c, tx - 3, y - 16, 7, 1, '#4a5a7a'); R(c, tx + 3, y - 20, 4, 6, '#15182a'); R(c, tx + 4, y - 21, 2, 1, '#6fe3ff');
  const k = Math.floor(t / 100) % 40;
  if (k === 0 || k === 1) { c.globalAlpha = 0.8; R(c, tx - 1, y - 18, 4, 3, '#ffffff'); c.globalAlpha = 1; for (let i = 0; i < 4; i++) P(c, tx + 5 + i * 3, y - 26 - i * 3, '#ffffff'); }
}

function drawFloater(c, a, t) {
  const x = Math.round(a.x), y = Math.round(a.y), f = a.dir > 0 ? 1 : -1;
  drawSuited(c, x, y, a.lk, 0);
  // jetpack puffs under the boots and a little scanner
  const k = Math.floor(t / 120) % 3;
  R(c, x + 1, y + 1, 2, 2 + k, '#ffd23d'); R(c, x + 5, y + 1, 2, 2 + ((k + 1) % 3), '#ffd23d');
  R(c, x + 1, y + 3 + k, 2, 1, '#ff7a2a'); R(c, x + 5, y + 3 + ((k + 1) % 3), 2, 1, '#ff7a2a');
  R(c, f > 0 ? x + 9 : x - 4, y - 8, 4, 3, '#2b3550'); P(c, f > 0 ? x + 10 : x - 3, y - 7, '#6fe3ff');
  // scan rings drifting down
  const r = (t / 90) % 14;
  c.globalAlpha = Math.max(0, 0.55 - r / 26);
  R(c, x + 4 - r, y + 6 + r, 2 * r + 1, 1, '#4de1ff');
  c.globalAlpha = 1;
}

function drawDome(c, a, t) {
  const x = Math.round(a.x), y = Math.round(a.y), gx = x + 18, k = Math.floor(t / 400) % 2;
  // generator machine with a hopper and a fuel tank
  R(c, gx - 7, y - 12, 14, 12, '#4a5064'); R(c, gx - 7, y - 12, 14, 2, '#8d96a8'); R(c, gx - 5, y - 9, 10, 4, '#15182a');
  P(c, gx - 3, y - 8, k ? '#5bd46a' : '#2b8a3a'); P(c, gx, y - 8, '#4de1ff'); P(c, gx + 3, y - 8, k ? '#ff7a2a' : '#8a3a1a');
  R(c, gx - 11, y - 14, 6, 6, '#5a3a24'); R(c, gx - 12, y - 15, 8, 1, '#7a5230');          // hopper with waste
  R(c, gx + 8, y - 10, 6, 10, '#e0453a'); R(c, gx + 8, y - 10, 6, 1, '#ff9a8a'); R(c, gx + 9, y - 5 - Math.floor(((t / 700) % 3)), 4, 1, '#ffd23d'); // fuel tank filling up
  R(c, gx - 1, y - 16, 2, 4, '#8d96a8'); R(c, gx - 2, y - 17, 4, 1, '#4de1ff');          // emitter
  // the dome: a thin shield bubble that shimmers
  const R0 = 34, cx = gx, cy = y - 2;
  for (let ang = 0; ang <= 180; ang += 3) {
    const rad = ang * Math.PI / 180, dx = Math.cos(rad) * R0, dy = Math.sin(rad) * R0 * 0.9;
    c.globalAlpha = 0.28 + 0.2 * Math.sin(t / 300 + ang / 14);
    P(c, cx + dx, cy - dy, '#7fe9ff');
  }
  c.globalAlpha = 0.07; for (let i = 0; i < R0; i += 2) R(c, cx - Math.sqrt(R0 * R0 - i * i), cy - i * 0.9, 2 * Math.sqrt(R0 * R0 - i * i), 2, '#4de1ff'); c.globalAlpha = 1;
  // Aiman feeds the hopper
  const tt = (t / 1500) % 2, carry = tt < 1;
  drawPerson(c, x - 4 + (carry ? Math.round((1 - tt) * -10) : 0), y, a.lk, 1, 0, false);
  if (carry) R(c, x + 5 + Math.round((1 - tt) * -10), y - 9, 4, 4, '#7a5a3a');
}

function drawCoder(c, a, t) {
  const x = Math.round(a.x), y = Math.round(a.y), k = Math.floor(t / 170) % 2;
  // desk with a big screen of scrolling code, a keyboard and a mug
  R(c, x + 8, y - 6, 24, 2, '#6b4a2a'); R(c, x + 9, y - 4, 2, 4, '#4a3320'); R(c, x + 29, y - 4, 2, 4, '#4a3320');
  R(c, x + 12, y - 20, 16, 13, '#15182a'); R(c, x + 13, y - 19, 14, 11, '#0b1d1a'); R(c, x + 19, y - 7, 2, 1, '#8d96a8');
  for (let i = 0; i < 5; i++) { const w = 3 + ((Math.floor(t / 300) + i * 3) % 7); R(c, x + 14, y - 18 + i * 2, w, 1, i % 2 ? '#5bd46a' : '#7fe9ff'); }
  P(c, x + 25, y - 18 + (k ? 0 : 1), '#ffd23d');
  R(c, x + 13, y - 7, 14, 1, '#b6c0d3');
  R(c, x + 28, y - 9, 3, 3, '#e8edf5'); P(c, x + 29, y - 10 - (k ? 1 : 0), '#ffffff');      // coffee, steaming
  drawSuited(c, x, y, a.lk, 0);
  R(c, x + 8, y - 7 - (k ? 1 : 0), 4, 1, a.lk.paint || '#8d96a8');                           // hands on the keys
}

function drawBrewer(c, a, t) {
  const x = Math.round(a.x), y = Math.round(a.y), k = Math.floor(t / 240) % 2;
  // copper kettle on a little fire, a barrel and a row of mugs
  R(c, x + 12, y - 12, 14, 12, '#c9702a'); R(c, x + 11, y - 13, 16, 2, '#e0903a'); R(c, x + 14, y - 11, 3, 8, '#e8a85a'); R(c, x + 13, y - 15, 12, 2, '#a85a1e');
  R(c, x + 12, y - 1, 14, 1, '#3a2a1a'); for (let i = 0; i < 4; i++) P(c, x + 14 + i * 3, y - 2 - ((Math.floor(t / 100) + i) % 3 === 0 ? 1 : 0), i % 2 ? '#ffd23d' : '#ff7a2a');
  for (let n = 0; n < 4; n++) { const ph = ((t / 300) + n * 1.7) % 6; c.globalAlpha = Math.max(0, 0.7 - ph / 8); P(c, x + 15 + n * 3 + Math.round(Math.sin(t / 250 + n)), y - 17 - ph, '#f6e9c0'); c.globalAlpha = 1; }   // foam and steam
  R(c, x + 29, y - 11, 11, 11, '#7a4a22'); R(c, x + 29, y - 8, 11, 1, '#c9a56a'); R(c, x + 29, y - 3, 11, 1, '#c9a56a'); R(c, x + 33, y - 8, 3, 3, '#ffd23d');   // barrel
  for (let i = 0; i < 3; i++) { R(c, x + 43 + i * 5, y - 6, 4, 6, '#f4f1e6'); R(c, x + 43 + i * 5, y - 6, 4, 2, '#e8b030'); R(c, x + 47 + i * 5, y - 5, 1, 3, '#f4f1e6'); }
  // Mike stirs, in a leather apron
  drawSuited(c, x, y, a.lk, 0);
  R(c, x + 2, y - 9, 4, 8, '#7a4a22'); R(c, x + 2, y - 9, 4, 1, '#c9a56a');
  R(c, x + 8, y - 12 + (k ? 1 : 0), 1, 10, '#c9a56a'); R(c, x + 8, y - 13 + (k ? 1 : 0), 4, 1, '#c9a56a');
}

function drawCar(c, a, t) {
  // a grey, angular, wedge-shaped electric pickup (not a brand copy: just the flat stainless-steel look)
  const x = Math.round(a.x), y = Math.round(a.y), dir = a.dir >= 0 ? 1 : -1;
  const rr = (dx, dy, w, h, col) => R(c, dir > 0 ? x + dx : x + 34 - dx - w, y + dy, w, h, col);
  const pp = (dx, dy, col) => P(c, dir > 0 ? x + dx : x + 33 - dx, y + dy, col);
  const moving = !(a.bikeS && a.bikeS.state === 'scan');
  if (moving) for (let i = 0; i < 4; i++) { c.globalAlpha = 0.5 - i * 0.1; P(c, dir > 0 ? x - 2 - i * 3 : x + 36 + i * 3, y - 1 - (i % 2), '#b8b0a0'); c.globalAlpha = 1; }
  // wedge: tall at the back, one long straight slope down to a low nose
  rr(0, -10, 34, 5, '#9aa0ab');                       // lower body
  rr(1, -11, 22, 1, '#c3c8d2');
  rr(0, -14, 22, 4, '#8b919c');                       // tall rear / bed side
  rr(6, -15, 14, 1, '#b4bac5');                       // flat roof line
  rr(20, -13, 4, 3, '#8b919c'); rr(24, -12, 4, 2, '#8b919c'); rr(28, -11, 4, 1, '#8b919c'); // the straight slope down
  rr(0, -6, 34, 1, '#5d636e');                        // sill
  // glass: one angular window
  rr(8, -13, 10, 3, '#1c2433'); rr(18, -12, 4, 2, '#1c2433'); rr(9, -13, 3, 1, '#3a4a66');
  // Elon at the wheel
  rr(10, -13, 4, 3, a.lk.paint || '#c9d2e3'); rr(11, -13, 2, 2, '#7fe9ff');
  // light bar across the nose, tail light, wheels
  rr(31, -10, 3, 1, '#e8f6ff'); rr(0, -10, 2, 1, '#ff3a4a');
  c.globalAlpha = 0.2; for (let i = 0; i < 9; i++) R(c, dir > 0 ? x + 34 + i : x - i - 1, y - 10 - (i >> 2), 1, 2 + (i >> 1), '#e8f6ff'); c.globalAlpha = 1;
  for (const wx of [4, 24]) { rr(wx, -6, 8, 7, '#15182a'); rr(wx + 1, -5, 6, 5, '#3a4260'); rr(wx + 3, -4, 2, 3, '#b6c0d3'); }
  if (!moving) { const k = Math.floor(t / 300) % 2; if (k) rr(8, -17, 4, 1, '#ffd23d'); }
}

function drawKitchenChef(c, a, t) {
  const x = Math.round(a.x), f = Math.round(a.y), kx = L.DORM_X + 36, k = Math.floor(t / 280) % 2;
  drawPerson(c, x, f, a.lk, -1, 0, false);
  // ladle in the pot, stirring
  R(c, x - 1, f - 8, 1, 2, a.lk.skin);
  R(c, kx + 14 + k * 2, f - 20, 1, 8, '#b6c0d3'); R(c, x - 6 + k, f - 11 + k, 6, 1, '#b6c0d3'); // arm + handle
  // flame under the pot and steam rising
  for (let i = 0; i < 5; i++) P(c, kx + 8 + i * 2, f - 14 - ((Math.floor(t / 90) + i) % 3 === 0 ? 1 : 0), i % 2 ? '#ffd23d' : '#ff7a2a');
  for (let n = 0; n < 4; n++) {
    const ph = ((t / 260) + n * 2.1) % 8;
    c.globalAlpha = 0.65 * (1 - ph / 8);
    P(c, kx + 12 + n * 2 + Math.round(Math.sin(t / 300 + n)), f - 21 - ph, '#ffffff');
    c.globalAlpha = 1;
  }
  if (Math.floor(t / 1700) % 3 === 0 && (t % 1700) < 500) { P(c, kx + 24, f - 24, '#ffd23d'); P(c, kx + 25, f - 25, '#ff9a3c'); } // a little taste-test sparkle
}

function drawDuty(c, a, t) {
  if (a.kitchen) return drawKitchenChef(c, a, t);
  const x = Math.round(a.x), y = Math.round(a.y), d = a.duty;
  const k = Math.floor(t / 260) % 2, dir = a.dir || 1;
  a.lk.curDir = dir;
  const sx = dir > 0 ? x + 9 : x - 2;
  switch (d) {
    case 'biker': drawBike(c, a, t); break;
    case 'float': drawFloater(c, a, t); break;
    case 'car': drawCar(c, a, t); break;
    case 'coder': drawCoder(c, a, t); break;
    case 'brew': drawBrewer(c, a, t); break;
    case 'dome': drawDome(c, a, t); break;
    case 'rocket': drawRocketScene(c, a, t); break;
    case 'grower': drawGrower(c, a, t); break;
    case 'photo': drawPhotographer(c, a, t); break;
    case 'fighter': {
      // alien fighter: red armour, orange visor, rifle on the back, flamethrower in the hands
      const t0 = y - 15, f = dir > 0 ? 1 : -1, fr = a.pause > 0 ? 0 : a.frame;
      drawSuited(c, x, y, { suit: '#e0453a', paint: a.lk.paint }, fr);
      R(c, x + 1, t0 + 1, 6, 4, '#ff8a2a'); R(c, x + 1, t0 + 3, 6, 2, '#c4561a'); P(c, x + 2, t0 + 1, '#ffe2a0'); P(c, x + 3, t0 + 1, '#ffe2a0');
      R(c, x - 1, t0 + 6, 2, 3, '#7a1f1f'); R(c, x + 7, t0 + 6, 2, 3, '#7a1f1f'); // shoulder plates
      R(c, x + 3, t0 + 6, 2, 4, '#7a1f1f'); // chest plate
      const bk = f > 0 ? x - 3 : x + 9; // fuel tank and rifle on the back
      R(c, bk, t0 + 6, 3, 7, '#ff8a2a'); R(c, bk, t0 + 6, 3, 1, '#ffd23d'); R(c, bk, t0 + 10, 3, 1, '#c4561a');
      R(c, f > 0 ? x - 1 : x + 5, t0 + 4, 1, 9, '#2b3550'); R(c, f > 0 ? x - 2 : x + 5, t0 + 3, 3, 1, '#2b3550');
      const gx = f > 0 ? x + 8 : x - 8; // flamethrower, pointing the way they face
      R(c, gx, t0 + 9, 8, 2, '#4a5064'); R(c, gx, t0 + 9, 8, 1, '#8d96a8');
      R(c, f > 0 ? gx : gx + 5, t0 + 11, 3, 2, '#b8741a');
      const tip = f > 0 ? gx + 8 : gx - 1, firing = a.hunt && a.hunt.state === 'fire';
      if (firing) {
        for (let k = 0; k < 9; k++) {
          const fy = t0 + 9 + ((k + Math.floor(t / 70)) % 3 === 0 ? -1 : 0), fx = f > 0 ? tip + k : tip - k;
          R(c, fx, fy, 1, 2 + (k < 5 ? 1 : 0), k < 3 ? '#ffe9a0' : k < 6 ? '#ff9a3c' : '#e0453a');
        }
      } else P(c, tip, t0 + 9, '#ffd23d');
      break;
    }
    case 'guard':
      drawSuited(c, x, y, a.lk, a.pause > 0 ? 0 : a.frame);
      R(c, sx, y - 22, 1, 20, '#b6c0d3'); R(c, sx - 1, y - 24, 3, 2, '#ffd23d');
      break;
    case 'janitor':
      drawSuited(c, x, y, a.lk, a.pause > 0 ? 0 : a.frame);
      R(c, sx, y - 14, 1, 14, '#c9a56a'); R(c, sx - (dir > 0 ? 0 : 1), y - 1, 2, 1, '#e6ebf3');
      break;
    case 'farm':
      R(c, x + 10, y - 2, 14, 2, '#7a4a2a');
      for (let i = 0; i < 4; i++) { const g = 1 + (Math.floor(t / 1100 + i * 1.7) % 4); R(c, x + 12 + i * 3, y - 2 - g, 1, g, '#5bd46a'); P(c, x + 11 + i * 3, y - 2 - g, '#3fa24e'); if (g > 2) P(c, x + 13 + i * 3, y - 2 - g, '#ff9ad1'); }
      drawSuited(c, x, y, a.lk, 0);
      R(c, x + 8, y - 5, 2, 2, '#4de1ff');
      if (Math.floor(t / 180) % 3 === 0) { P(c, x + 10, y - 4, '#a6f2ff'); P(c, x + 11, y - 3, '#a6f2ff'); }
      break;
    case 'chef':
      drawSuited(c, x, y, a.lk, 0);
      R(c, x + 10, y - 1, 5, 1, '#4a5064');
      P(c, x + 12, y - 2, '#ff9a3c'); P(c, x + 11, y - 2, k ? '#ffd23d' : '#ff9a3c'); P(c, x + 13, y - 2, k ? '#ff9a3c' : '#ffd23d');
      R(c, x + 10, y - 5, 5, 3, '#6b7389'); R(c, x + 10, y - 5, 5, 1, '#8d96a8');
      P(c, x + 12, y - 7 - k, 'rgba(255,255,255,0.7)');
      break;
    case 'comms':
      drawSuited(c, x, y, a.lk, 0);
      R(c, x + 10, y - 9, 1, 9, '#7f8aa2'); R(c, x + 8, y - 10, 5, 2, '#b6c0d3'); P(c, x + 10, y - 12, k ? '#ff5d6c' : '#7f2a35');
      break;
    case 'miner': {
      const h = a.dig, f = dir > 0 ? 1 : -1;
      const digging = h && h.state === 'dig';
      const swing = digging ? Math.floor(t / 230) % 2 : 0;
      if (a.c.look === 'raider') drawRaider(c, x, y, a.lk, dir, a.frame && !digging ? 1 : 0);
      else { drawSuited(c, x, y, a.lk, a.frame && !digging ? 1 : 0); P(c, x + 4, y - 15, '#ffe9a0'); }
      // shovel: raised, then driven into the ground
      const hx = f > 0 ? x + 9 : x - 2, bx = f > 0 ? x + 14 : x - 7;
      if (swing) { for (let i = 0; i < 6; i++) P(c, hx + f * i, y - 11 + i * 1.5, '#9a6a3a'); R(c, bx - (f > 0 ? 0 : 1), y - 2, 3, 2, '#b6c0d3'); }
      else { R(c, hx + (f > 0 ? 0 : 0), y - 16, 1, 12, '#9a6a3a'); R(c, hx - 1, y - 5, 3, 2, '#b6c0d3'); }
      if (h && h.q) {
        const q = h.q, qx = Math.round(q.x), qy = Math.round(q.y);
        if (h.state === 'dig' || h.state === 'gem' || h.state === 'take') {
          // the hole and a pile of dirt
          R(c, qx - 5, qy, 10, 2, '#4a4658'); R(c, qx - 3, qy + 1, 6, 1, '#2b2838');
          const hgt = Math.round(3 * (h.state === 'dig' ? q.n : 1));
          for (let i = 0; i < hgt; i++) R(c, qx + 5 - i, qy - 1 - i, 1 + i * 2 > 4 ? 4 : 1 + i * 2, 1, '#8a7a68');
        }
        if (h.state === 'dig' && swing === 0) for (let i = 0; i < 5; i++) { const kk = (t / 230) % 1; P(c, qx + Math.cos(i * 1.4) * (3 + kk * 6), qy - 2 - Math.sin(kk * 3.1) * 6 - i % 2, '#a09484'); }
        const gc = [['#4de1ff', '#c8f6ff'], ['#ff5d9e', '#ffc2dc'], ['#5bd46a', '#c4f5c9'], ['#ffd23d', '#fff0a0']][h.gem || 0];
        const gemAt = (gx, gy) => { P(c, gx, gy - 2, gc[1]); R(c, gx - 1, gy - 1, 3, 1, gc[0]); R(c, gx - 2, gy, 5, 1, gc[0]); R(c, gx - 1, gy + 1, 3, 1, gc[0]); P(c, gx, gy + 2, gc[0]); };
        if (h.state === 'gem') {
          const e = Math.min(1, (t - h.t0) / 900);
          gemAt(qx, qy - 3 - Math.round(e * 9) - Math.round(Math.sin(t / 120)));
          if (Math.floor(t / 150) % 2) { P(c, qx - 4, qy - 10, '#ffffff'); P(c, qx + 4, qy - 12, '#ffffff'); }
        } else if (h.state === 'take') {
          const e = Math.min(1, (t - h.t0) / 500);
          gemAt(Math.round(qx + (x + 4 - qx) * e), Math.round(qy - 12 + (y - 12 - (qy - 12)) * e));
        }
      }
      break;
    }
    case 'build':
      drawSuited(c, x, y, a.lk, k ? 1 : 0);
      R(c, x + 8, y - (k ? 11 : 6), 1, 4, '#b6c0d3'); R(c, x + 7, y - (k ? 12 : 7), 3, 1, '#7f8aa2');
      R(c, x + 12, y - 2, 7, 2, '#b8741a'); R(c, x + 12, y - 2, 7, 1, '#e0a24a');
      if (!k) { P(c, x + 11, y - 4, '#ffcf3d'); P(c, x + 10, y - 6, '#ffffff'); }
      break;
    default: drawSuited(c, x, y, a.lk, 0);
  }
}

// the light on each floor: lamp colour and a soft tint over the room
const MOODS = [
  { lamp: '#bfeaff', tint: '#4de1ff', a: 0.07 },  // command: cool screens
  { lamp: '#ffd08a', tint: '#ff9a3c', a: 0.13 },  // galley: warm kitchen
  { lamp: '#e6c8ff', tint: '#b48cff', a: 0.12 },  // lounge: purple dusk
  { lamp: '#d4ffc9', tint: '#5bd46a', a: 0.10 },  // greenhouse
  { lamp: '#ffb0d0', tint: '#ff5d9e', a: 0.11 },  // arcade pink
];

// ---- little pictures on the wall, one per person, from their job -------------
const ICONS = {
  chef:    { c: ['#ffffff', '#8d96a8'], b: ['.xxx.', 'xxxxx', 'xxxxx', 'ooooo', 'ooooo'] },
  plant:   { c: ['#5bd46a', '#b8741a'], b: ['x.x.x', '.xxx.', '..x..', '.ooo.', '.ooo.'] },
  wrench:  { c: ['#b6c0d3', '#ffcf3d'], b: ['xx.xx', '.xxx.', '..o..', '..o..', '.ooo.'] },
  flame:   { c: ['#ff7a2a', '#ffe9a0'], b: ['..x..', '.xxx.', 'xxoxx', 'xooox', '.xxx.'] },
  cross:   { c: ['#35c4a0', '#ffffff'], b: ['.xxx.', 'xxoxx', 'xooox', 'xxoxx', '.xxx.'] },
  mop:     { c: ['#6fb1ff', '#c9a56a'], b: ['..o..', '..o..', '..o..', '.xxx.', 'xxxxx'] },
  antenna: { c: ['#ff5d6c', '#b6c0d3'], b: ['x.o.x', '.xox.', '..o..', '..o..', '.ooo.'] },
  pick:    { c: ['#b6c0d3', '#9a6a3a'], b: ['.xxx.', 'x.o.x', '..o..', '..o..', '..o..'] },
  star:    { c: ['#ffd23d', '#ffffff'], b: ['..x..', 'xxxxx', '.xxx.', 'xx.xx', 'x...x'] },
  palette: { c: ['#ff5d9e', '#ffffff'], b: ['.xxx.', 'xoxxx', 'xxxox', 'xoxxx', '.xxx.'] },
  crate:   { c: ['#b8741a', '#e0a24a'], b: ['xxxxx', 'xooox', 'xooox', 'xooox', 'xxxxx'] },
  flask:   { c: ['#8a6cf0', '#6fe3ff'], b: ['..x..', '..x..', '.xxx.', 'xxoxx', 'xxxxx'] },
  shield:  { c: ['#b6c0d3', '#ffd23d'], b: ['xxxxx', 'xooox', 'xooox', '.xox.', '..x..'] },
  heart:   { c: ['#ff5d6c', '#ffffff'], b: ['.x.x.', 'xxxxx', 'xxxxx', '.xxx.', '..x..'] },
};
const ICON_FOR = [
  [/it professional|programm|computer|coder/, 'star'], [/beer|brew/, 'chef'],
  [/moonbike|explor|scout/, 'star'], [/rocket/, 'flame'], [/photo/, 'flask'], [/food|grower/, 'plant'],
  [/chef|cook|baker|kitchen|empanada/, 'chef'], [/botan|farm|garden|plant/, 'plant'],
  [/repair|fix|mechanic|technician|builder|build|engineer|construct|plumb|weld|solar|electric/, 'wrench'],
  [/fight|alien|flame/, 'flame'], [/therap|medic|doctor|nurse|health|psych/, 'cross'],
  [/janitor|clean|sweep/, 'mop'], [/communic|radio|antenna|signal|network|operator/, 'antenna'],
  [/mine|miner|dig/, 'pick'], [/captain|commander|pilot/, 'star'], [/artist|paint|design|\bai\b|musician|poet/, 'palette'],
  [/seller|market|shop|owner|trader|merchant/, 'crate'], [/scien|geolog|astro|lab|research|chem/, 'flask'],
  [/armor|guard|security|soldier/, 'shield'],
];
function iconFor(col) {
  const r = String(col.role || '').toLowerCase();
  if (col.look === 'fighter') return 'flame';
  for (const [re, n] of ICON_FOR) if (re.test(r)) return n;
  return 'heart';
}
function drawIcon(c, x, y, name) {
  const ic = ICONS[name] || ICONS.heart;
  R(c, x, y, 7, 7, '#0b0e1a'); R(c, x + 1, y + 1, 5, 5, '#1c2347');
  ic.b.forEach((row, ry) => { for (let rx = 0; rx < 5; rx++) { const ch = row[rx]; if (ch === 'x') P(c, x + 1 + rx, y + 1 + ry, ic.c[0]); else if (ch === 'o') P(c, x + 1 + rx, y + 1 + ry, ic.c[1]); } });
}

// ---- the world ---------------------------------------------------------------
export class World {
  constructor(opts = {}) {
    this.skyPad = opts.skyPad || 0; // extra sky above the colony (used by the video)
    this.groundPad = opts.groundPad || 0; // extra ground below it (used by the video)
    this.selected = null;
    this.hover = null;
    this.actors = [];
    this.labels = [];
  }

  build(m) {
    this.m = m;
    const W = (this.W = L.W);
    const dormNeed = m.modules * L.MOD_H + 4 + L.MOD_H + 30;
    const beaconNeed = m.beaconMax * L.SEG_H + 40;
    const H = (this.H = 80 + this.groundPad + Math.max(dormNeed, beaconNeed) + 130 + this.skyPad);
    const G = (this.G = H - 80 - this.groundPad);

    // sky, Earth and ground only depend on the size, so keep them between rebuilds
    const key = `${W}x${H}`;
    if (this.baseKey !== key) {
      this.base = makeCanvas(W, H);
      const bc = this.base.getContext('2d');
      this.drawSky(bc);
      this.drawEarth(bc);
      this.drawGround(bc);
      this.baseKey = key;
    }
    this.bg = makeCanvas(W, H);
    const c = this.bg.getContext('2d');
    c.drawImage(this.base, 0, 0);
    this.drawLander(c);
    this.drawBeacon(c);
    this.drawDepot(c);
    this.drawCamp(c);
    this.drawTank(c);
    this.drawDorm(c);
    this.drawPods(c);
    this.drawApts(c);

    this.buf = makeCanvas(W, H);
    this.bctx = this.buf.getContext('2d');
    this.makeActors();
    this.makeLabels();
  }

  // Sky: banded gradient with ordered dithering, plus stars.
  drawSky(c) {
    const { W, G } = this;
    const img = c.createImageData(W, G);
    const cols = PAL.space.map(rgb);
    const n = cols.length - 1;
    for (let y = 0; y < G; y++) {
      const v = Math.pow(y / G, 1.4) * n;
      const i = Math.min(n - 1, Math.floor(v)), f = v - i;
      for (let x = 0; x < W; x++) {
        const col = f * 16 > BAYER[y & 3][x & 3] ? cols[i + 1] : cols[i];
        const o = (y * W + x) * 4;
        img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = 255;
      }
    }
    c.putImageData(img, 0, 0);

    const r = mulberry(7);
    this.twinkles = [];
    const put = (x, y, big) => {
      const roll = r();
      const col = roll < 0.75 ? PAL.star : roll < 0.9 ? PAL.star2 : PAL.star3;
      c.globalAlpha = 0.45 + r() * 0.55;
      P(c, x, y, col);
      if (big) { c.globalAlpha = 0.35; P(c, x - 1, y, col); P(c, x + 1, y, col); P(c, x, y - 1, col); P(c, x, y + 1, col); }
      c.globalAlpha = 1;
      if (r() < 0.18 && this.twinkles.length < 70) this.twinkles.push({ x, y, col, sp: 0.0008 + r() * 0.002, ph: r() * 6.28 });
    };
    const density = Math.max(1, G / 450);
    for (let i = 0; i < 320 * density; i++) put(Math.floor(r() * W), Math.floor(r() * (G - 30)), r() < 0.04);
    // a faint band of stars running across the sky
    for (let i = 0; i < 260; i++) {
      const t = r();
      const x = t * W;
      const y = 40 + t * (G * 0.45) + (r() + r() + r() - 1.5) * 34;
      if (y > 0 && y < G - 30) put(Math.floor(x), Math.floor(y), false);
    }
  }

  drawEarth(c) {
    const cx = 700, cy = this.G - 175, r = 24; // low enough to share the first view with the colony
    this.earth = { x: cx, y: cy, r };
    const Lx = -0.62, Ly = -0.32, Lz = 0.72;
    const rr = mulberry(99);
    for (let dy = -r - 2; dy <= r + 2; dy++) {
      for (let dx = -r - 2; dx <= r + 2; dx++) {
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > r + 0.5) {
          if (d < r + 2.2 && BAYER[(dy + 64) & 3][(dx + 64) & 3] < 6 && dx < 6) { c.globalAlpha = 0.5; P(c, cx + dx, cy + dy, PAL.atmo); c.globalAlpha = 1; }
          continue;
        }
        const nx = dx / r, ny = dy / r, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
        const lam = nx * Lx + ny * Ly + nz * Lz;
        const n = vnoise(nx * 2.6 + 4, ny * 2.6 + nz * 1.3 + 2, 3) * 0.7 + vnoise(nx * 6, ny * 6, 5) * 0.3;
        const cl = vnoise(nx * 4 + 9, ny * 7 + 1, 8);
        const land = n > 0.56;
        let col;
        if (lam < 0.04) {
          col = land && rr() < 0.12 ? PAL.city : PAL.night;
        } else if (cl > 0.7) {
          col = lam > 0.35 ? PAL.cloud : PAL.m3;
        } else if (land) {
          col = lam > 0.42 ? PAL.land : PAL.landD;
        } else {
          col = lam > 0.42 ? PAL.ocean : PAL.oceanD;
        }
        if (d > r - 1.2 && lam > 0.1) col = PAL.atmo;
        P(c, cx + dx, cy + dy, col);
      }
    }
  }

  drawGround(c) {
    const { W, H, G } = this;
    // far ridge
    for (let x = 0; x < W; x++) {
      const h = 8 + 18 * vnoise(x / 70, 0, 11) + 6 * vnoise(x / 19, 3, 12);
      const top = Math.round(G - h);
      R(c, x, top, 1, G - top, PAL.far0);
      P(c, x, top, PAL.far1);
      if (vnoise(x / 6, 2, 13) > 0.7) P(c, x, top + 1, PAL.far1);
    }
    // near ridge
    for (let x = 0; x < W; x++) {
      const h = 2 + 7 * vnoise(x / 33, 7, 21);
      const top = Math.round(G - h);
      R(c, x, top, 1, G - top, PAL.g1);
      P(c, x, top, PAL.g2);
    }
    // ground plane
    const r = mulberry(31);
    for (let y = G; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const v = vnoise(x / 11, y / 4, 17) * 0.7 + r() * 0.3;
        const depth = (y - G) / (H - G);
        const col = v < 0.3 ? PAL.g2 : v < 0.72 ? PAL.g3 : (depth < 0.5 ? PAL.g4 : PAL.g3);
        P(c, x, y, col);
      }
    }
    R(c, 0, G, W, 1, PAL.g4);
    // craters
    this.craters = [];
    for (let i = 0; i < 16; i++) {
      const cx = Math.floor(r() * W), cy = G + 12 + Math.floor(r() * (H - G - 18));
      const rx = 6 + Math.floor(r() * 18), ry = Math.max(2, Math.round(rx * 0.32));
      this.craters.push({ x: cx, y: cy, rx, ry });
      for (let dy = -ry - 2; dy <= ry + 2; dy++) {
        for (let dx = -rx - 3; dx <= rx + 3; dx++) {
          const e = (dx / rx) ** 2 + (dy / ry) ** 2;
          let col = null;
          if (e <= 1) col = e > 0.6 && dy < 0 ? PAL.g0 : dy < 0 ? PAL.g1 : PAL.g2;
          else if (e <= 1.4 && dy > 0) col = PAL.g5;
          else if (e <= 1.3 && dy < 0) col = PAL.g4;
          if (col && cy + dy >= G + 2 && cy + dy < H) P(c, cx + dx, cy + dy, col);
        }
      }
    }
    // rocks
    for (let i = 0; i < 60; i++) {
      const x = Math.floor(r() * W), y = G + 3 + Math.floor(r() * (H - G - 4));
      const w = 1 + Math.floor(r() * 3);
      R(c, x, y, w, 1, PAL.g1);
      P(c, x, y - 1, PAL.g5);
    }
    // footprint trail between buildings
    for (let x = 60; x < W - 20; x += 5) {
      const y = G + 6 + Math.round(Math.sin(x / 40) * 2);
      P(c, x, y, PAL.g2);
      P(c, x + 2, y + 1, PAL.g2);
    }
  }

  drawLander(c) {
    const G = this.G;
    line(c, 16, G - 1, 22, G - 12, PAL.m3);
    line(c, 44, G - 1, 38, G - 12, PAL.m3);
    R(c, 14, G - 1, 4, 1, PAL.m4);
    R(c, 42, G - 1, 4, 1, PAL.m4);
    R(c, 20, G - 26, 20, 14, PAL.gold);
    for (let y = G - 26; y < G - 12; y += 3) R(c, 20, y, 20, 1, PAL.goldD);
    R(c, 20, G - 26, 1, 14, PAL.white);
    R(c, 23, G - 35, 14, 9, PAL.m4);
    R(c, 23, G - 35, 14, 1, PAL.m5);
    R(c, 26, G - 32, 3, 2, PAL.o2);
    line(c, 30, G - 35, 30, G - 42, PAL.m3);
    R(c, 28, G - 43, 5, 1, PAL.m4);
    R(c, 26, G - 12, 8, 3, PAL.m2);
    // flag
    line(c, 54, G - 1, 54, G - 22, PAL.m4);
    R(c, 55, G - 22, 9, 6, PAL.orange);
    R(c, 55, G - 17, 9, 1, PAL.orangeD);
    P(c, 58, G - 20, PAL.white); P(c, 59, G - 20, PAL.white); P(c, 58, G - 19, PAL.white);
  }

  beaconGeom(s) {
    const G = this.G;
    const yb = G - 3 - s * L.SEG_H, yt = yb - L.SEG_H;
    const hw0 = 13 - s * 0.35, hw1 = 13 - (s + 1) * 0.35;
    return { yb, yt, hw0, hw1 };
  }

  drawBeacon(c) {
    const { G, m } = this;
    const cx = L.BEACON_X;
    R(c, cx - 20, G - 3, 40, 3, PAL.m2);
    R(c, cx - 20, G - 3, 40, 1, PAL.m3);
    for (let s = 0; s < m.beaconMax; s++) {
      const { yb, yt, hw0, hw1 } = this.beaconGeom(s);
      const built = s < m.beacon;
      const pat = built ? null : dots;
      const rail = built ? PAL.m3 : PAL.m2;
      const brace = built ? PAL.m2 : PAL.m1;
      line(c, cx - hw0, yb, cx - hw1, yt, rail, pat);
      line(c, cx + hw0, yb, cx + hw1, yt, rail, pat);
      if (built) { line(c, cx - hw0 + 1, yb, cx - hw1 + 1, yt, PAL.m4); line(c, cx + hw0 - 1, yb, cx + hw1 - 1, yt, PAL.m2); }
      line(c, cx - hw0, yb, cx + hw1, yt, brace, pat);
      line(c, cx + hw0, yb, cx - hw1, yt, brace, pat);
      line(c, cx - hw1, yt, cx + hw1, yt, rail, pat);
    }
    const topS = Math.max(0, m.beacon);
    const { yb } = this.beaconGeom(topS);
    const hw = 13 - topS * 0.35;
    this.beaconTop = yb;
    if (m.beacon > 0) {
      R(c, cx - hw - 2, yb - 2, hw * 2 + 5, 2, PAL.m4);
    }
    if (m.beacon >= m.beaconMax) {
      // dish
      R(c, cx - 9, yb - 6, 19, 1, PAL.m5);
      R(c, cx - 7, yb - 5, 15, 1, PAL.m4);
      R(c, cx - 4, yb - 4, 9, 2, PAL.m3);
      line(c, cx, yb - 6, cx, yb - 12, PAL.m4);
    } else {
      line(c, cx, yb - 2, cx, yb - 8, PAL.m4);
    }
    this.beaconFullTop = this.beaconGeom(m.beaconMax - 1).yt;
  }

  drawDepot(c) {
    const G = this.G, x0 = L.DEPOT_X, w = 72;
    R(c, x0, G - 30, w, 30, PAL.m2);
    R(c, x0, G - 30, w, 1, PAL.m3);
    R(c, x0, G - 30, 1, 30, PAL.m3);
    R(c, x0 + w - 1, G - 30, 1, 30, PAL.m1);
    // awning
    for (let x = 0; x < w + 4; x++) {
      const col = Math.floor(x / 4) % 2 ? PAL.white : PAL.orange;
      R(c, x0 - 2 + x, G - 37, 1, 6 + (x % 4 === 1 || x % 4 === 2 ? 1 : 0), col);
    }
    R(c, x0 - 2, G - 38, w + 4, 1, PAL.orangeD);
    this.stalls = [];
    const shops = this.m.shops || [];
    for (let i = 0; i < 3; i++) {
      const sx = x0 + 5 + i * 22, sy = G - 25;
      this.stalls.push({ x: sx + 8, y: sy - 2 });
      const shop = shops[i];
      if (shop) {
        R(c, sx, sy, 17, 15, PAL.lampDim);
        R(c, sx + 1, sy + 1, 15, 13, '#3a2f2a');
        c.globalAlpha = 0.35; R(c, sx + 1, sy + 1, 15, 4, PAL.lamp); c.globalAlpha = 1;
        const rr = mulberry(strHash(shop.name || 'shop'));
        for (let k = 0; k < 6; k++) R(c, sx + 2 + k * 2, sy + 8 + Math.floor(rr() * 2), 1, 3, SUIT[Math.floor(rr() * SUIT.length)]);
      } else {
        R(c, sx, sy, 17, 15, PAL.wall0);
        dashRect(c, sx, sy, 17, 15, PAL.m3);
      }
      R(c, sx - 1, sy + 14, 19, 2, PAL.m4);
    }
  }

  drawCamp(c) {
    const G = this.G, x0 = L.CAMP_X;
    // the crater bus: waits here until the next module has room
    const bx = x0 + 6;
    R(c, bx, G - 17, 46, 13, PAL.m4); R(c, bx, G - 17, 46, 2, '#e6ebf3');
    R(c, bx, G - 8, 46, 3, PAL.orange); R(c, bx, G - 8, 46, 1, '#ffb25a');
    for (let k = 0; k < 4; k++) { R(c, bx + 3 + k * 10, G - 14, 8, 5, '#2a3e66'); R(c, bx + 4 + k * 10, G - 13, 6, 2, PAL.o2); }
    R(c, bx + 41, G - 15, 5, 11, '#2a3e66'); R(c, bx + 42, G - 14, 3, 5, PAL.o2); // door at the front
    R(c, bx + 20, G - 20, 8, 3, PAL.m3); P(c, bx + 24, G - 22, PAL.red); // roof beacon
    for (const wx of [bx + 7, bx + 33]) { disc(c, wx, G - 3, 4, '#15182a'); disc(c, wx, G - 3, 2, PAL.m3); }
    R(c, bx - 3, G - 7, 3, 2, PAL.m2); // bumper
    // lamp post
    line(c, x0 + 54, G - 1, x0 + 54, G - 18, PAL.m3);
    R(c, x0 + 52, G - 20, 5, 2, PAL.lamp);
    c.globalAlpha = 0.12; disc(c, x0 + 54, G - 14, 9, PAL.lamp); c.globalAlpha = 1;
  }

  drawTank(c) {
    const G = this.G, x0 = L.TANK_X;
    const lvl = Math.max(0, Math.min(100, this.m.oxygen));
    R(c, x0 + 2, G - 70, 10, 2, PAL.m3);
    R(c, x0 + 1, G - 68, 12, 62, PAL.m3);
    R(c, x0 + 3, G - 66, 8, 58, PAL.wall0);
    const fh = Math.round((lvl / 100) * 58);
    const col = lvl > 50 ? PAL.o2 : lvl > 25 ? PAL.warn : PAL.red;
    R(c, x0 + 3, G - 8 - fh, 8, fh, col);
    c.globalAlpha = 0.35; R(c, x0 + 4, G - 8 - fh, 1, fh, '#ffffff'); c.globalAlpha = 1;
    for (let k = 1; k < 4; k++) R(c, x0 + 11, G - 8 - k * 14.5, 2, 1, PAL.m5);
    R(c, x0 + 1, G - 6, 12, 2, PAL.m2);
    R(c, x0 + 2, G - 4, 2, 4, PAL.m2);
    R(c, x0 + 10, G - 4, 2, 4, PAL.m2);
    R(c, x0 + 13, G - 22, 7, 2, PAL.m3);
    this.tankTop = G - 70;
  }

  modY(i) {
    const yB = this.G - i * L.MOD_H;
    return { yB, yT: yB - L.MOD_H };
  }

  drawDorm(c) {
    const { m, G } = this;
    const x0 = L.DORM_X, w = L.DORM_W;
    for (let i = 0; i < m.modules; i++) this.drawModule(c, i, m.moduleNames[i]);
    const topY = this.modY(m.modules - 1).yT;
    this.dormTop = topY;
    // roof
    R(c, x0 - 2, topY - 4, w + 4, 4, PAL.m3);
    R(c, x0 - 2, topY - 4, w + 4, 1, PAL.m4);
    // small dish
    R(c, x0 + 10, topY - 8, 9, 1, PAL.m4);
    R(c, x0 + 12, topY - 7, 5, 1, PAL.m3);
    R(c, x0 + 14, topY - 6, 1, 2, PAL.m3);
    // airlock on ground floor
    R(c, x0 + w, G - 26, 10, 26, PAL.m2);
    R(c, x0 + w, G - 26, 10, 1, PAL.m3);
    R(c, x0 + w + 2, G - 22, 6, 22, PAL.m1);
    for (let y = G - 22; y < G; y += 4) { R(c, x0 + w + 2, y, 6, 2, PAL.warn); }
    R(c, x0 + w + 3, G - 20, 4, 4, PAL.o2d);
    // next module, under construction
    const nb = topY - 4, nt = nb - L.MOD_H;
    dashRect(c, x0, nt, w, L.MOD_H, PAL.m3);
    this.nextModule = { y: nt - 22 };
    // one wall panel per follow, filling from the bottom row up
    const per = m.followsPerModule, cols = Math.ceil(per / 2);
    const pw = w / cols, ph = L.MOD_H / 2;
    for (let p = 0; p < per; p++) {
      const col = p % cols, row = 1 - Math.floor(p / cols);
      const px = Math.round(x0 + col * pw), py = nt + row * ph;
      const pwi = Math.round(x0 + (col + 1) * pw) - px;
      if (p < m.nextProgress) {
        R(c, px + 1, py + 1, pwi - 2, ph - 2, PAL.m2);
        R(c, px + 1, py + 1, pwi - 2, 1, PAL.m4);
        R(c, px + 1, py + ph - 2, pwi - 2, 1, PAL.m1);
        P(c, px + 3, py + 3, PAL.m4); P(c, px + pwi - 4, py + 3, PAL.m4);
        P(c, px + 3, py + ph - 4, PAL.m4); P(c, px + pwi - 4, py + ph - 4, PAL.m4);
      } else {
        line(c, px + 2, py + ph / 2, px + pwi - 3, py + ph / 2, PAL.m1, dots);
      }
    }
    // crane
    const cx = x0 + w + 8;
    R(c, cx, nt - 10, 3, nb - nt + 10 + (G - nb), PAL.orange);
    for (let y = nt - 10; y < G; y += 6) line(c, cx, y, cx + 2, y + 3, PAL.orangeD);
    R(c, x0 + 90, nt - 12, cx - x0 - 87, 3, PAL.orange);
    for (let x = x0 + 90; x < cx; x += 6) line(c, x, nt - 12, x + 3, nt - 10, PAL.orangeD);
    line(c, x0 + 110, nt - 9, x0 + 110, nb - 10, PAL.m1);
    R(c, x0 + 104, nb - 10, 13, 5, PAL.m3);
    R(c, x0 + 104, nb - 10, 13, 1, PAL.m4);
    // stacked panels waiting on the roof
    R(c, x0 + 150, nb - 6, 16, 2, PAL.m4);
    R(c, x0 + 151, nb - 8, 14, 2, PAL.m3);
    R(c, x0 + 152, nb - 10, 12, 2, PAL.m4);
  }

  drawModule(c, i, name) {
    const x0 = L.DORM_X, w = L.DORM_W;
    const { yB, yT } = this.modY(i);
    const H = L.MOD_H;
    R(c, x0, yT, w, H, PAL.m2);
    R(c, x0 + 3, yT + 3, w - 6, H - 7, PAL.wall1);
    for (let x = x0 + 3; x < x0 + w - 3; x += 24) R(c, x, yT + 3, 1, H - 7, PAL.wall2);
    R(c, x0 + 3, yB - 12, w - 6, 8, PAL.wall0);
    R(c, x0 + 3, yB - 13, w - 6, 1, PAL.wall2);
    // ceiling, floor, walls
    R(c, x0, yT, w, 3, PAL.m3);
    R(c, x0, yT + 2, w, 1, PAL.m1);
    R(c, x0, yB - 4, w, 4, PAL.m3);
    R(c, x0, yB - 4, w, 1, PAL.m4);
    R(c, x0, yT, 3, H, PAL.m3);
    R(c, x0, yT, 1, H, PAL.m4);
    R(c, x0 + w - 3, yT, 3, H, PAL.m2);
    for (let x = x0 + 4; x < x0 + w - 3; x += 8) P(c, x, yT + 1, PAL.m4);
    // lamps
    const mood = MOODS[i % MOODS.length];
    for (const lx of [x0 + 56, x0 + 150]) {
      R(c, lx, yT + 3, 7, 1, mood.lamp);
      c.globalAlpha = 0.07;
      for (let k = 0; k < 14; k++) R(c, lx + 3 - k, yT + 4 + k, k * 2 + 1, 1, mood.lamp);
      c.globalAlpha = 1;
    }
    // porthole
    disc(c, x0 + 142, yT + 20, 6, PAL.m3);
    disc(c, x0 + 142, yT + 20, 5, PAL.space[1]);
    P(c, x0 + 140, yT + 18, PAL.star); P(c, x0 + 144, yT + 22, PAL.star2); P(c, x0 + 143, yT + 17, PAL.star);
    P(c, x0 + 139, yT + 17, PAL.m4);
    this.drawProps(c, (name || '').toUpperCase(), i, x0, yT, yB);
    // 8 bunks per floor: four frames of two beds. Better beds for higher ranks.
    this.drawBeds(c, i, x0, yT, yB, i === 0 ? 2 : 4);
    this.drawGallery(c, i, x0, yT);
    // each floor has its own light: a soft tint over the whole room
    c.globalAlpha = mood.a; R(c, x0 + 3, yT + 3, L.DORM_W - 6, L.MOD_H - 7, mood.tint); c.globalAlpha = 1;
  }

  // bunk frames: two on the left wall, two on the right, each frame is one bunk (a stack of beds)
  bedX(x0, f) { return f < 2 ? x0 + 5 + f * 15 : x0 + L.DORM_W - 34 + (f - 2) * 15; }

  drawBeds(c, i, x0, yT, yB, levels) {
    const base = this.m.bunkBase ? this.m.bunkBase(i) : i * 8, fw = 15;
    for (let f = 0; f < 4; f++) {
      const bx = this.bedX(x0, f);
      const suite = base + f * levels < 4;
      const post = suite ? '#e0b030' : PAL.m2;
      R(c, bx, yT + 11, 1, yB - 4 - (yT + 11), post);
      R(c, bx + fw - 1, yT + 11, 1, yB - 4 - (yT + 11), post);
      if (suite) {
        c.globalAlpha = 0.12; R(c, bx - 2, yT + 8, fw + 4, yB - yT - 12, '#b48cff'); c.globalAlpha = 1;
        R(c, bx, yT + 9, fw, 2, '#7a4cd6');
        for (let q = 0; q < fw; q += 3) P(c, bx + q, yT + 11, '#a07bf0');
        R(c, bx + 5, yT + 6, 5, 2, '#ffd23d'); P(c, bx + 5, yT + 5, '#ffd23d'); P(c, bx + 7, yT + 4, '#ffd23d'); P(c, bx + 9, yT + 5, '#ffd23d');
        P(c, bx + 7, yT + 7, '#ff5d9e');
        P(c, bx + 7, yT + 14, '#fff2b8');
        c.globalAlpha = 0.18; R(c, bx + 5, yT + 13, 5, 3, '#ffe9a0'); c.globalAlpha = 1;
      }
      for (let lv = 0; lv < levels; lv++) {
        const k = f * levels + lv, abs = base + k;
        const by = levels === 2 ? (lv === 0 ? yB - 10 : yB - 22) : yB - 8 - lv * 9;
        const bw = fw - 2;
        if (abs < 4) {
          R(c, bx + 1, by, bw, 2, '#e0b030');
          R(c, bx + 1, by - 3, bw, 3, '#6b3fc8'); R(c, bx + 1, by - 3, bw, 1, '#a07bf0');
          for (let q = 2; q < bw; q += 4) P(c, bx + q, by - 2, '#ffd23d');
          R(c, bx + 1, by - 5, 5, 2, PAL.white); R(c, bx + 7, by - 5, 5, 2, '#fff2b8');
          R(c, bx + 1, by + 2, bw, 1, '#4de1ff');
        } else if (abs < 12) {
          R(c, bx + 1, by, bw, 2, PAL.m3);
          R(c, bx + 1, by - 2, bw, 2, BLANKET[abs % BLANKET.length]);
          R(c, bx + 1, by - 3, 4, 2, PAL.white);
        } else {
          R(c, bx + 1, by, bw, 1, PAL.m3);
          R(c, bx + 1, by - 1, bw, 1, '#8d96a8');
        }
      }
    }
  }

  // the wall between the bunks: one little picture for everyone who sleeps on this floor, from their job
  drawGallery(c, i, x0, yT) {
    const people = this.m.cols.filter((p) => p.home && p.home.kind === 'dorm' && p.home.module === i).sort((a, b) => a.home.slot - b.home.slot);
    people.forEach((p, n) => {
      const row = Math.floor(n / 11), col = n % 11;
      drawIcon(c, x0 + 40 + col * 8, yT + 5 + row * 8, iconFor(p));
    });
  }

  drawProps(c, name, i, x0, yT, yB) {
    const f = yB - 4; // floor top
    const kinds = ['COMMAND', 'GALLEY', 'BUNK ROOM', 'MESS HALL', 'GREENHOUSE', 'LAB', 'RADIO ROOM', 'WORKSHOP', 'MED BAY', 'GYM', 'OBSERVATORY', 'ARCADE', 'LIBRARY'];
    let k = kinds.find((kk) => name.includes(kk)) || kinds[i % kinds.length];
    const X = x0 + 36;
    switch (k) {
      case 'GALLEY': { // the kitchen: counter, stove with a pot, hood, shelf of jars, fridge, hanging pans
        R(c, X + 2, f - 10, 62, 10, PAL.m3); R(c, X + 2, f - 10, 62, 1, PAL.m4);           // counter
        R(c, X + 6, f - 14, 16, 4, '#2b3550'); R(c, X + 6, f - 14, 16, 1, '#4a5a7a');      // stove top
        R(c, X + 9, f - 19, 10, 5, PAL.m5); R(c, X + 9, f - 19, 10, 1, '#e6ebf3'); R(c, X + 7, f - 17, 2, 1, PAL.m5); R(c, X + 19, f - 17, 2, 1, PAL.m5); // pot
        R(c, X + 4, f - 30, 20, 3, PAL.m3); R(c, X + 8, f - 33, 12, 3, PAL.m2);            // hood
        R(c, X + 28, f - 28, 26, 2, PAL.m4);                                              // shelf
        ['#ff5d6c', '#ffd23d', '#5bd46a', '#4da3ff', '#ff9a3c'].forEach((col, n) => { R(c, X + 30 + n * 5, f - 33, 4, 5, col); R(c, X + 30 + n * 5, f - 33, 4, 1, '#ffffff'); });
        for (let n = 0; n < 3; n++) { R(c, X + 30 + n * 9, f - 24, 1, 4, PAL.m3); R(c, X + 28 + n * 9, f - 20, 5, 3, PAL.m4); R(c, X + 29 + n * 9, f - 19, 3, 1, PAL.m2); } // hanging pans
        R(c, X + 56, f - 24, 10, 24, '#e6ebf3'); R(c, X + 56, f - 24, 10, 1, '#ffffff'); R(c, X + 56, f - 12, 10, 1, '#8d96a8'); R(c, X + 63, f - 20, 1, 4, '#8d96a8'); R(c, X + 63, f - 9, 1, 4, '#8d96a8');
        break;
      }
      case 'COMMAND':
        R(c, X + 4, f - 11, 52, 2, PAL.m4); R(c, X + 6, f - 9, 2, 9, PAL.m2); R(c, X + 52, f - 9, 2, 9, PAL.m2);
        for (let s = 0; s < 3; s++) { const sx = X + 8 + s * 16; R(c, sx, f - 25, 13, 10, PAL.m1); R(c, sx + 1, f - 24, 11, 8, PAL.o2d); R(c, sx + 2, f - 22, 6, 1, PAL.o2); R(c, sx + 2, f - 20, 8, 1, PAL.o2); R(c, sx + 5, f - 15, 3, 4, PAL.m2); }
        R(c, X + 24, f - 6, 8, 2, PAL.red); R(c, X + 27, f - 4, 2, 4, PAL.m2);
        break;
      case 'BUNK ROOM':
        break;
      case 'MESS HALL':
        R(c, X + 8, f - 10, 48, 2, PAL.m4); R(c, X + 10, f - 8, 2, 8, PAL.m2); R(c, X + 52, f - 8, 2, 8, PAL.m2);
        for (let s = 0; s < 4; s++) { R(c, X + 13 + s * 11, f - 11, 4, 1, PAL.white); R(c, X + 12 + s * 11, f - 5, 6, 1, PAL.m3); R(c, X + 14 + s * 11, f - 4, 2, 4, PAL.m2); }
        R(c, X + 30, f - 14, 6, 3, PAL.orange); R(c, X + 31, f - 15, 4, 1, PAL.orangeD);
        R(c, X + 4, f - 30, 18, 6, PAL.m1); R(c, X + 5, f - 29, 16, 4, PAL.warn);
        break;
      case 'GREENHOUSE':
        R(c, X, yT + 5, 64, 1, PAL.purple);
        c.globalAlpha = 0.1; R(c, X, yT + 6, 64, f - yT - 6, PAL.purple); c.globalAlpha = 1;
        for (let s = 0; s < 3; s++) {
          const px = X + 2 + s * 21;
          R(c, px, f - 5, 18, 5, PAL.wood); R(c, px, f - 5, 18, 1, '#9a6538');
          for (let p = 0; p < 4; p++) {
            const h = 5 + ((s * 7 + p * 3) % 9);
            R(c, px + 2 + p * 4, f - 5 - h, 1, h, PAL.greenD);
            R(c, px + 1 + p * 4, f - 5 - h, 3, 2, PAL.green);
            P(c, px + 3 + p * 4, f - 3 - h + 2, PAL.green);
            if ((s + p) % 3 === 0) P(c, px + 2 + p * 4, f - 6 - h, PAL.red);
          }
        }
        break;
      case 'LAB':
        R(c, X + 4, f - 10, 56, 2, PAL.m4); R(c, X + 6, f - 8, 2, 8, PAL.m2); R(c, X + 56, f - 8, 2, 8, PAL.m2);
        [[X + 8, PAL.green], [X + 15, PAL.o2], [X + 22, '#ff7eb6'], [X + 29, PAL.warn]].forEach(([fx, col]) => { R(c, fx + 1, f - 17, 2, 3, PAL.m4); R(c, fx, f - 14, 4, 4, col); R(c, fx, f - 14, 4, 1, PAL.m5); });
        R(c, X + 40, f - 18, 3, 8, PAL.m2); R(c, X + 38, f - 12, 8, 2, PAL.m2); R(c, X + 41, f - 21, 4, 3, PAL.m3);
        R(c, X + 12, f - 32, 26, 12, PAL.m1); R(c, X + 13, f - 31, 24, 10, PAL.wall0);
        line(c, X + 14, f - 23, X + 22, f - 28, PAL.green); line(c, X + 22, f - 28, X + 28, f - 25, PAL.green); line(c, X + 28, f - 25, X + 35, f - 30, PAL.green);
        break;
      case 'RADIO ROOM':
        R(c, X + 4, f - 30, 20, 30, PAL.m1); R(c, X + 4, f - 30, 20, 1, PAL.m3);
        for (let y = 0; y < 6; y++) for (let x = 0; x < 4; x++) P(c, X + 7 + x * 4, f - 27 + y * 4, (x + y) % 3 ? PAL.green : PAL.red);
        R(c, X + 30, f - 10, 30, 2, PAL.m4); R(c, X + 32, f - 8, 2, 8, PAL.m2); R(c, X + 56, f - 8, 2, 8, PAL.m2);
        R(c, X + 34, f - 18, 14, 8, PAL.m2); disc(c, X + 38, f - 14, 2, PAL.m4); disc(c, X + 44, f - 14, 2, PAL.m4);
        R(c, X + 52, f - 17, 1, 7, PAL.m3); R(c, X + 51, f - 19, 3, 3, PAL.m1);
        break;
      case 'WORKSHOP':
        R(c, X + 4, f - 32, 40, 16, PAL.wood);
        for (let x = 0; x < 9; x++) for (let y = 0; y < 3; y++) P(c, X + 6 + x * 4, f - 30 + y * 5, '#5a3820');
        line(c, X + 9, f - 29, X + 9, f - 20, PAL.m4); R(c, X + 7, f - 29, 5, 2, PAL.m3);
        line(c, X + 18, f - 29, X + 22, f - 21, PAL.m4); line(c, X + 30, f - 28, X + 30, f - 20, PAL.red); R(c, X + 29, f - 21, 3, 2, PAL.m4);
        R(c, X + 4, f - 10, 40, 2, PAL.m4); R(c, X + 6, f - 8, 2, 8, PAL.m2); R(c, X + 40, f - 8, 2, 8, PAL.m2);
        R(c, X + 48, f - 10, 12, 10, PAL.orangeD); R(c, X + 48, f - 10, 12, 1, PAL.orange); line(c, X + 48, f - 10, X + 59, f - 1, PAL.orange);
        break;
      case 'MED BAY':
        R(c, X + 6, f - 8, 34, 3, PAL.white); R(c, X + 6, f - 10, 7, 2, PAL.white); R(c, X + 8, f - 5, 2, 5, PAL.m3); R(c, X + 36, f - 5, 2, 5, PAL.m3);
        R(c, X + 44, f - 30, 11, 11, PAL.white); R(c, X + 48, f - 28, 3, 7, PAL.red); R(c, X + 46, f - 26, 7, 3, PAL.red);
        R(c, X + 46, f - 16, 2, 16, PAL.m3); R(c, X + 44, f - 18, 6, 3, PAL.o2);
        break;
      case 'GYM':
        R(c, X + 4, f - 4, 26, 4, PAL.m1); line(c, X + 4, f - 4, X + 28, f - 7, PAL.m3); R(c, X + 26, f - 18, 2, 12, PAL.m2); R(c, X + 22, f - 18, 8, 2, PAL.m3);
        R(c, X + 38, f - 3, 16, 1, PAL.m4); R(c, X + 37, f - 5, 3, 5, PAL.m1); R(c, X + 52, f - 5, 3, 5, PAL.m1);
        R(c, X + 40, f - 26, 14, 1, PAL.m4); R(c, X + 39, f - 28, 2, 5, PAL.red); R(c, X + 53, f - 28, 2, 5, PAL.red);
        break;
      case 'OBSERVATORY':
        line(c, X + 20, f - 1, X + 26, f - 12, PAL.m3); line(c, X + 32, f - 1, X + 26, f - 12, PAL.m3);
        for (let k2 = 0; k2 < 4; k2++) line(c, X + 22 + k2, f - 14 - k2, X + 36 + k2, f - 28 - k2, PAL.m4);
        R(c, X + 36, f - 32, 5, 5, PAL.m5);
        R(c, X + 44, f - 30, 16, 12, PAL.space[2]); for (let k2 = 0; k2 < 6; k2++) P(c, X + 46 + ((k2 * 5) % 13), f - 28 + ((k2 * 3) % 9), PAL.star);
        line(c, X + 46, f - 28, X + 51, f - 25, PAL.star2); line(c, X + 51, f - 25, X + 57, f - 27, PAL.star2);
        break;
      case 'ARCADE':
        for (const [ax, col] of [[X + 6, '#ff7eb6'], [X + 24, PAL.o2], [X + 42, PAL.warn]]) {
          R(c, ax, f - 24, 13, 24, PAL.m1); R(c, ax, f - 24, 13, 3, col);
          R(c, ax + 2, f - 19, 9, 7, PAL.wall0); P(c, ax + 4, f - 16, col); P(c, ax + 7, f - 15, PAL.white);
          R(c, ax + 1, f - 11, 11, 2, PAL.m3); P(c, ax + 4, f - 12, PAL.red);
        }
        break;
      case 'LIBRARY':
      default:
        R(c, X + 4, f - 32, 56, 32, PAL.wood);
        for (let s = 0; s < 3; s++) {
          R(c, X + 4, f - 32 + s * 11 + 9, 56, 2, '#5a3820');
          for (let b = 0; b < 16; b++) {
            const h = 6 + ((b * 7 + s) % 3);
            R(c, X + 6 + b * 3, f - 32 + s * 11 + 9 - h, 2, h, SUIT[(b + s * 3) % SUIT.length]);
          }
        }
        break;
    }
  }

  // Pods: one row, evenly spaced, each a bigger dome with a window and door.
  podPos(k) {
    return { x: L.PODS_X + k * L.POD_GAP, base: this.G };
  }

  drawPods(c) {
    const { m } = this;
    const RAD = 16;
    for (let k = 0; k < m.podCount; k++) {
      const { x, base } = this.podPos(k);
      const cx = x + RAD;
      const top = base - 5;
      if (!m.podsOpen) {
        dashRect(c, x - 1, top, RAD * 2 + 3, 5, PAL.m2);
        for (let a = 0; a <= 180; a += 7) {
          const rad = (a * Math.PI) / 180;
          P(c, cx + Math.round(Math.cos(rad) * RAD), top - Math.round(Math.sin(rad) * RAD), PAL.m2);
        }
        continue;
      }
      // dome
      for (let dy = 0; dy <= RAD; dy++) {
        const hw = Math.round(Math.sqrt(RAD * RAD - dy * dy));
        R(c, cx - hw, top - dy, hw * 2 + 1, 1, PAL.m3);
        P(c, cx - hw, top - dy, PAL.m4);
        P(c, cx + hw, top - dy, PAL.m1);
      }
      R(c, cx - 8, top - 13, 5, 1, PAL.m5);
      R(c, cx - 10, top - 10, 2, 1, PAL.m5);
      // base ring + legs
      R(c, x - 1, top, RAD * 2 + 3, 5, PAL.m2);
      R(c, x - 1, top, RAD * 2 + 3, 1, PAL.m4);
      for (let lx = x + 3; lx < x + RAD * 2; lx += 6) P(c, lx, top + 2, PAL.m4);
      // number plate
      R(c, cx - 3, top + 1, 7, 3, PAL.m1);
      // window
      const occ = m.cols.find((cc) => cc.home && cc.home.kind === 'pod' && cc.home.idx === k);
      disc(c, cx - 2, top - 8, 6, PAL.m1);
      disc(c, cx - 2, top - 8, 5, occ ? '#4a3a24' : PAL.wall0);
      if (occ) { c.globalAlpha = 0.35; disc(c, cx - 2, top - 10, 3, PAL.lamp); c.globalAlpha = 1; }
      // door
      R(c, cx + 7, top - 9, 5, 9, PAL.m1);
      R(c, cx + 8, top - 8, 3, 8, occ ? PAL.lampDim : PAL.m2);
      // little antenna
      line(c, cx + 4, top - RAD + 1, cx + 6, top - RAD - 4, PAL.m4);
      P(c, cx + 6, top - RAD - 5, occ ? PAL.green : PAL.m2);
    }
  }

  aptRect(idx) {
    const f = Math.floor(idx / 2), k = idx % 2;
    const x = L.APT_X + k * (L.APT_W / 2);
    const yB = this.G - f * L.APT_H;
    return { x, yB, yT: yB - L.APT_H, w: L.APT_W / 2 };
  }

  drawApts(c) {
    const { m, G } = this;
    const X = L.APT_X, W = L.APT_W, Hh = L.APT_H * 2;
    if (!m.aptsOpen) {
      dashRect(c, X, G - Hh, W, Hh, PAL.m2);
      line(c, X, G - L.APT_H, X + W - 1, G - L.APT_H, PAL.m2, dots);
      line(c, X + W / 2, G - Hh, X + W / 2, G - 1, PAL.m2, dots);
      return;
    }
    R(c, X - 2, G - Hh - 4, W + 4, Hh + 4, PAL.m2);
    for (let idx = 0; idx < 4; idx++) {
      const { x, yB, yT, w } = this.aptRect(idx);
      const occ = m.cols.find((cc) => cc.home && cc.home.kind === 'apt' && cc.home.idx === idx);
      R(c, x + 3, yT + 3, w - 6, L.APT_H - 7, occ ? PAL.wall2 : PAL.wall0);
      R(c, x, yB - 4, w, 4, PAL.m3); R(c, x, yB - 4, w, 1, PAL.m4);
      R(c, x, yT, w, 3, PAL.m3);
      R(c, x, yT, 3, L.APT_H, PAL.m3);
      if (occ) {
        R(c, x + w / 2 - 4, yT + 3, 9, 1, PAL.lamp);
        c.globalAlpha = 0.04; for (let k = 0; k < 14; k++) R(c, x + w / 2 - k, yT + 4 + k, k * 2 + 1, 1, PAL.lamp); c.globalAlpha = 1;
      }
      // window with the Earth in it
      R(c, x + 8, yT + 9, 18, 13, PAL.m3); R(c, x + 9, yT + 10, 16, 11, PAL.space[1]);
      disc(c, x + 20, yT + 15, 3, PAL.ocean); P(c, x + 19, yT + 14, PAL.land); P(c, x + 12, yT + 12, PAL.star);
      // sofa + plant
      R(c, x + 34, yB - 11, 22, 4, '#7d4fd6'); R(c, x + 34, yB - 14, 22, 3, '#6a3fbd'); R(c, x + 34, yB - 14, 2, 10, '#6a3fbd'); R(c, x + 54, yB - 14, 2, 10, '#6a3fbd');
      R(c, x + 59, yB - 9, 4, 5, PAL.wood); R(c, x + 59, yB - 14, 4, 5, PAL.green); P(c, x + 60, yB - 15, PAL.green);
    }
    R(c, X + W / 2 - 1, G - Hh, 2, Hh - 4, PAL.m2);
    // roof garden
    R(c, X - 2, G - Hh - 5, W + 4, 1, PAL.m4);
    for (let x = X; x < X + W; x += 3) { R(c, x, G - Hh - 8, 2, 3, x % 2 ? PAL.green : PAL.greenD); }
    for (let x = X - 2; x < X + W + 2; x += 5) R(c, x, G - Hh - 12, 1, 7, PAL.m3);
    R(c, X - 2, G - Hh - 12, W + 4, 1, PAL.m3);
  }

  // ---- the alien fighter: walks from crater to crater, an alien pops out, he burns it ----
  huntStep(a, t, dt) {
    const all = (this.craters || []).filter((q) => q.x > 20 && q.x < this.W - 20);
    if (!all.length) return;
    const mid = L.DORM_X + L.DORM_W / 2;
    this.hunts = this.hunts || [...all].sort((p, q) => Math.abs(p.x - mid) - Math.abs(q.x - mid)).slice(0, 6);
    const h = a.hunt || (a.hunt = { state: 'idle', t0: t, n: 0 });
    if (h.state === 'idle') {
      if (t - h.t0 < 600) return;
      let q; do { q = this.hunts[Math.floor(Math.random() * this.hunts.length)]; } while (q === h.q && this.hunts.length > 1);
      h.q = q; h.side = a.x < q.x ? -1 : 1;
      h.tx = q.x + h.side * 22; h.ty = Math.min(this.H - 4, q.y + 3);
      h.state = 'walk';
    } else if (h.state === 'walk') {
      const dx = h.tx - a.x, dy = h.ty - a.y, d = Math.hypot(dx, dy);
      if (d < 1.5) { h.state = 'pop'; h.t0 = t; a.dir = h.side > 0 ? -1 : 1; a.frame = 0; return; }
      const sp = 0.035 * dt;
      a.x += (dx / d) * Math.min(sp, d); a.y += (dy / d) * Math.min(sp, d);
      if (Math.abs(dx) > 0.5) a.dir = dx > 0 ? 1 : -1;
      a.ft += dt; if (a.ft > 140) { a.ft = 0; a.frame ^= 1; }
    } else {
      a.frame = 0; a.dir = h.side > 0 ? -1 : 1;
      const e = t - h.t0;
      if (h.state === 'pop' && e > 900) { h.state = 'fire'; h.t0 = t; }
      else if (h.state === 'fire' && e > 1500) { h.state = 'zap'; h.t0 = t; }
      else if (h.state === 'zap' && e > 600) { h.state = 'idle'; h.t0 = t; h.n++; }
    }
  }
  drawHuntAlien(c, a, t) {
    const h = a.hunt; if (!h || !h.q || h.state === 'walk' || h.state === 'idle') return;
    const e = t - h.t0, x = Math.round(h.q.x), y = Math.round(h.q.y);
    if (h.state === 'zap') {
      const k = e / 600;
      for (let n = 0; n < 10; n++) {
        const ang = n * 0.63 + 0.3, r = 2 + k * 9;
        P(c, x + Math.cos(ang) * r, y - 4 + Math.sin(ang) * r * 0.8 + k * 3, n % 3 === 0 ? '#ffe9a0' : n % 3 === 1 ? '#ff7a2a' : '#6be06a');
      }
      return;
    }
    const vis = h.state === 'pop' ? Math.max(1, Math.round(10 * Math.min(1, e / 800))) : 10;
    const jx = h.state === 'fire' ? (Math.floor(t / 60) % 2 ? 1 : -1) : 0;
    const hot = h.state === 'fire' && Math.floor(t / 90) % 2;
    const G1 = hot ? '#ff9a7a' : '#6be06a', G2 = hot ? '#d2553a' : '#3aa34a';
    const rows = [
      [-2, 1, G2], [2, 1, G2],                    // antenna tips
      [-2, 1, G1], [2, 1, G1],                    // antennae
      [-3, 7, G1], [-3, 7, G1], [-3, 7, G1], [-2, 5, G1], // head
      [-1, 3, G2], [-1, 3, G2],                   // body
    ];
    rows.forEach(([ox, w, col], r) => { if (r < vis) R(c, x + ox + jx, y - vis + r, w, 1, col); });
    if (vis >= 6) { const ey = y - vis + 4; R(c, x - 2 + jx, ey, 2, 2, '#0b0e1a'); R(c, x + 1 + jx, ey, 2, 2, '#0b0e1a'); P(c, x - 2 + jx, ey, '#ffffff'); P(c, x + 1 + jx, ey, '#ffffff'); }
    if (vis >= 9) P(c, x + jx, y - vis + 7, '#0b0e1a');
  }

  // ---- the miner: digs here and there in front of the base and collects gems ----
  digStep(a, t, dt) {
    if (!this.digSpots) this.digSpots = [0, 1, 2, 3, 4, 5].map((k) => ({ x: L.DORM_X + 20 + k * 52, y: this.G + 8 + [2, 9, 4, 11, 6, 13][k], n: 0 }));
    const h = a.dig || (a.dig = { state: 'idle', t0: t, gems: 0 });
    if (h.state === 'idle') {
      if (t - h.t0 < 500) return;
      let q; do { q = this.digSpots[Math.floor(Math.random() * this.digSpots.length)]; } while (q === h.q && this.digSpots.length > 1);
      h.q = q; q.n = 0; h.side = a.x < q.x ? -1 : 1; h.tx = q.x + h.side * 11; h.ty = q.y + 1; h.state = 'walk';
    } else if (h.state === 'walk') {
      const dx = h.tx - a.x, dy = h.ty - a.y, d = Math.hypot(dx, dy);
      if (d < 1.2) { h.state = 'dig'; h.t0 = t; a.frame = 0; return; }
      const sp = 0.03 * dt;
      a.x += (dx / d) * Math.min(sp, d); a.y += (dy / d) * Math.min(sp, d);
      if (Math.abs(dx) > 0.5) a.dir = dx > 0 ? 1 : -1;
      a.ft += dt; if (a.ft > 140) { a.ft = 0; a.frame ^= 1; }
    } else {
      a.frame = 0; a.dir = h.side > 0 ? -1 : 1;
      const e = t - h.t0;
      if (h.state === 'dig') { h.q.n = Math.min(1, e / 2400); if (e > 2400) { h.state = 'gem'; h.t0 = t; h.gem = h.gems++ % 4; } }
      else if (h.state === 'gem' && e > 1000) { h.state = 'take'; h.t0 = t; }
      else if (h.state === 'take' && e > 500) { h.state = 'idle'; h.t0 = t; }
    }
  }

  // ---- SugMabals: scouts the moon on a moonbike ----
  bikeStep(a, t, dt) {
    const h = a.bikeS || (a.bikeS = { state: 'ride', t0: t, tx: a.x, ty: a.y });
    const G = this.G;
    if (h.state === 'scan') {
      a.frame = 0;
      if (t - h.t0 > 1800) { h.state = 'ride'; h.t0 = t; h.tx = 30 + Math.random() * 690; h.ty = G + 6 + Math.random() * 18; }
      return;
    }
    const dx = h.tx - a.x, dy = h.ty - a.y, d = Math.hypot(dx, dy);
    if (d < 2) { h.state = 'scan'; h.t0 = t; return; }
    const sp = 0.045 * dt;
    a.x += (dx / d) * Math.min(sp, d); a.y += (dy / d) * Math.min(sp, d);
    if (Math.abs(dx) > 1) a.dir = dx > 0 ? 1 : -1;
    a.ft += dt; if (a.ft > 70) { a.ft = 0; a.frame ^= 1; }
    if (h.t0 === t || (a.x < 0)) h.t0 = t;
  }

  // ---- Mir Shahbaz: floats above the base and measures the air and gravity ----
  floatStep(a, t) {
    const u = t / 1000, x0 = L.DORM_X - 20, span = L.DORM_W + 40;
    a.x = x0 + span * (0.5 + 0.5 * Math.sin(u * 0.28));
    a.y = this.dormTop - 58 + Math.sin(u * 1.3) * 4;   // high over the roof
    a.dir = Math.cos(u * 0.28) > 0 ? 1 : -1; a.frame = 0;
    const ev = this.m.event, warn = ev && ev.state === 'incoming' ? `Meteors in ${ev.daysLeft} day${ev.daysLeft === 1 ? '' : 's'}!` : ev && ev.state === 'now' ? 'Take cover!' : 'Still floating.';
    a.say = ['Air: fine.', '', 'Gravity: low.', '', warn, ''][Math.floor(t / 2200) % 6];
  }

  // ---- Quandale: builds a rocket, it blows up, he is black, and he starts over (a loop of 14 seconds) ----
  rocketStep(a, t) {
    t += a.rkShift || 0;
    const per = 14000, n = Math.floor(t / per), ph = (t % per) / 1000;
    a.rk = { n: n + 1, ph };
    a.say = '';
    if (ph < 5.4) { a.soot = 0; if (ph > 0.4 && ph < 1.4) a.say = n ? 'Attempt #' + (n + 1) + '. This time.' : 'I can build a rocket.'; }
    else if (ph < 8) { if (ph > 5.8 && ph < 7.7) a.say = ['3...', '2...', '1...'][Math.min(2, Math.floor((ph - 5.8) / 0.65))]; }
    else if (ph < 9.3) a.say = '';
    else if (ph < 10.2) a.say = 'BOOM!';
    else if (ph < 12.6) { a.soot = 1; if (ph > 10.6) a.say = ph < 11.6 ? '*cough*' : 'It was a small boom.'; }
    else { a.soot = Math.max(0, 1 - (ph - 12.6) / 0.8); if (ph > 12.9) a.say = 'Again.'; }
    a.dir = -1; a.frame = 0;
  }

  // ---- the coming event: a meteor shower and the base shield -----
  // The shield is charged by follows and shares (see model.event). It fills from the sides up; the open gap at the top is where rocks get through.
  drawEvent(c, t, dt) {
    const ev = this.m.event;
    if (!ev) return;
    const G = this.G, cx = L.DORM_X + L.DORM_W / 2, rx = L.DORM_W / 2 + 28, top = this.dormTop - 14, hgt = G - top, pct = ev.pct / 100;
    const E = this.ev || (this.ev = { rocks: [], fx: [], fires: [], next: t + 2500 });
    // the dome: the covered part glows cyan, the open part blinks red
    for (let i = 0; i <= 96; i++) {
      const ang = Math.PI * i / 96, u = Math.abs(Math.cos(ang));
      const px = Math.round(cx + Math.cos(ang) * rx), py = Math.round(G - Math.sin(ang) * hgt);
      if (u >= 1 - pct - 1e-6) { c.globalAlpha = 0.7 + 0.25 * Math.sin(t / 260 + i / 5); R(c, px - 1, py - 1, 3, 3, '#7fe9ff'); c.globalAlpha = 0.3; R(c, px - 2, py + 2, 5, 2, '#4de1ff'); }
      else if (ev.state !== 'over' && i % 3 === 0) { c.globalAlpha = 0.35 + 0.6 * ((Math.floor(t / 400) % 2)); R(c, px, py, 2, 2, '#ff5d6c'); }
    }
    if (pct >= 1) { c.globalAlpha = 0.05; for (let y = top; y < G; y += 2) { const w = Math.sqrt(1 - ((G - y) / hgt) ** 2) * rx; R(c, cx - w, y, 2 * w, 2, '#4de1ff'); } }
    c.globalAlpha = 1;
    // falling rocks: rarely two days out, more often tomorrow, a storm on the day
    const rate = ev.state === 'now' ? 260 : ev.state === 'incoming' ? (ev.daysLeft >= 2 ? 9000 : 4200) : 0;
    if (rate && t >= E.next) {
      E.next = t + rate * (0.6 + Math.random() * 0.8);
      const tx = cx + (Math.random() * 2 - 1) * (rx + 60), u = Math.abs(tx - cx) / rx;
      const covered = u <= 1 && u >= 1 - pct;
      const onBase = tx > L.DORM_X && tx < L.DORM_X + L.DORM_W;
      const ty = covered ? G - Math.sqrt(1 - u * u) * hgt : onBase ? this.dormTop : G + 4 + Math.random() * 10;
      const dur = 900 + Math.random() * 500, vx = 0.18 + Math.random() * 0.1;
      E.rocks.push({ tx, ty, covered, onBase, t0: t, dur, x0: tx - vx * dur, y0: ty - 0.55 * dur * 0.9, big: Math.random() < 0.3 });
    }
    E.rocks = E.rocks.filter((r) => {
      const k = (t - r.t0) / r.dur;
      if (k >= 1) {
        E.fx.push({ x: r.tx, y: r.ty, t0: t, covered: r.covered, big: r.big });
        if (!r.covered && r.onBase && ev.outcome !== 'safe' && E.fires.length < 7) E.fires.push({ x: r.tx, y: r.ty, t0: t });
        return false;
      }
      const hx = r.x0 + (r.tx - r.x0) * k, hy = r.y0 + (r.ty - r.y0) * k;
      for (let j = 0; j < 14; j++) { const f = j / 14; c.globalAlpha = 1 - f; P(c, hx - (r.tx - r.x0) * 0.03 * j * 0.6, hy - (r.ty - r.y0) * 0.03 * j * 0.6, j < 3 ? '#ffe9a0' : j < 8 ? '#ff9a3c' : '#e0453a'); }
      c.globalAlpha = 1; R(c, hx, hy, r.big ? 3 : 2, r.big ? 3 : 2, '#fff2b8');
      return true;
    });
    E.fx = E.fx.filter((f) => {
      const age = t - f.t0, dur = f.covered ? 600 : 800;
      if (age > dur) return false;
      const k = age / dur;
      c.globalAlpha = 1 - k;
      if (f.covered) { const r = 2 + k * (f.big ? 12 : 8); for (let a2 = 0; a2 < 14; a2++) { const an = a2 / 14 * Math.PI * 2; P(c, f.x + Math.cos(an) * r, f.y + Math.sin(an) * r * 0.7, a2 % 2 ? '#c8f6ff' : '#4de1ff'); } }
      else { const r = 2 + k * (f.big ? 9 : 6); for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const dd = Math.hypot(dx, dy); if (dd <= r) P(c, f.x + dx, f.y + dy * 0.8, dd < r * 0.4 ? '#fff2b8' : dd < r * 0.7 ? '#ffd23d' : '#ff7a2a'); } }
      c.globalAlpha = 1;
      return true;
    });
    // damage that stays: fires and smoke on the roof (rocks that got through, or after the day if the shield was not full)
    let burns = E.fires.map((f) => [f.x, f.y]);
    if (ev.state === 'over' && ev.outcome !== 'safe' && !burns.length) burns = [[L.DORM_X + 40, this.dormTop], [L.DORM_X + 120, this.dormTop], [L.DORM_X + 170, this.dormTop]].slice(0, ev.outcome === 'wrecked' ? 3 : 1);
    for (const [bx, by] of burns) {
      for (let i = 0; i < 5; i++) P(c, bx - 2 + i, by - 1 - ((Math.floor(t / 90) + i) % 3 === 0 ? 1 : 0), i % 2 ? '#ffd23d' : '#ff7a2a');
      R(c, bx - 3, by, 7, 1, '#2b2838');
      for (let n = 0; n < 4; n++) { const ph = ((t / 380) + n * 1.9) % 7; c.globalAlpha = Math.max(0, 0.6 - ph / 11); R(c, bx - 1 + n + Math.round(Math.sin(t / 400 + n)), by - 3 - ph * 2, 3, 2, '#6b6f80'); c.globalAlpha = 1; }
    }
  }

  // ---- little conversations ------------------------------------------------
  tickChats(t, dt) {
    this.chatT = (this.chatT == null ? 2500 : this.chatT) - dt;
    if (this.chatT > 0) return;
    this.chatT = 3500 + Math.random() * 4500;
    const free = this.actors.filter((a) => a.kind === 'dorm' && !a.duty && !a.desk && !a.chat && !a.head);
    if (free.length < 2) return;
    const doc = free.filter((a) => /therap|medic|doctor|nurse|psych/i.test(a.c.role));
    let leader = doc.length && Math.random() < 0.75 ? doc[Math.floor(Math.random() * doc.length)] : free[Math.floor(Math.random() * free.length)];
    const mates = free.filter((a) => a !== leader && a.c.home.module === leader.c.home.module);
    if (!mates.length) return;
    const other = mates[Math.floor(Math.random() * mates.length)];
    const end = t + 9000;
    leader.therapist = /therap|medic|doctor|nurse|psych/i.test(leader.c.role);
    leader.chat = { partner: other, leader, end, t0: t, talking: false, role: 'lead' };
    other.chat = { partner: leader, leader, end, t0: t, talking: false, role: 'listen' };
    other.pause = 0; other.frame = 0;
  }
  stepChat(a, t, dt) {
    const ch = a.chat;
    if (t > ch.end || !ch.partner.chat) { a.chat = null; ch.leader.therapist = ch.leader.therapist; return; }
    if (ch.role === 'listen') { a.frame = 0; if (ch.leader.chat && ch.leader.chat.talking) { ch.talking = true; ch.t0 = ch.leader.chat.t0; a.dir = ch.partner.x > a.x ? 1 : -1; } return; }
    const tx = Math.max(a.minX, Math.min(a.maxX, ch.partner.x + (a.x < ch.partner.x ? -11 : 11)));
    if (Math.abs(a.x - tx) > 1) {
      a.dir = tx > a.x ? 1 : -1; a.x += a.dir * 0.02 * dt; a.ft += dt; if (a.ft > 140) { a.ft = 0; a.frame ^= 1; }
    } else {
      a.frame = 0; a.dir = ch.partner.x > a.x ? 1 : -1;
      if (!ch.talking) { ch.talking = true; ch.t0 = t; }
    }
  }

  // ---- actors -------------------------------------------------------------
  makeActors() {
    const { m, G } = this;
    const rr = mulberry(5);
    // keep people where they were if their home didn't change
    const homeKey = (cc) => cc.handle + '|' + JSON.stringify(cc.home);
    const prev = new Map((this.actors || []).map((a) => [homeKey(a.c), a]));
    this.actors = [];
    this._duty = {};
    for (const col of m.cols) {
      const h = col.home;
      if (!h) continue;
      const old = prev.get(homeKey(col));
      if (old) { old.c = col; if (old.duty) this._duty[old.duty] = (this._duty[old.duty] || 0) + 1; this.actors.push(old); continue; }
      const lk = looksFor(col.handle, col.role);
      lk.paint = suitColor(col.name || col.handle);
      const a = { c: col, lk, kind: h.kind, dir: rr() < 0.5 ? -1 : 1, frame: 0, ft: 0, pause: rr() * 3000, speed: 0.008 + rr() * 0.01 };
      const duty = (!col.founder && (h.kind === 'dorm' || h.kind === 'camp')) ? (col.look === 'fighter' ? 'fighter' : dutyFor(col.role)) : null; // the Commander stays at the command desk
      if (duty === 'chef' && m.modules > 1) { // the chef cooks in the galley on the second floor
        a.duty = 'chef'; a.kitchen = true; a.static = true; a.dir = -1;
        a.x = L.DORM_X + 36 + 22; a.y = this.modY(1).yB - 4;
        this.actors.push(a);
        continue;
      }
      if (duty === 'coder') { // Dane works inside the base, at a computer on the command floor
        a.duty = 'coder'; a.static = true; a.dir = 1;
        a.x = L.DORM_X + 104; a.y = this.modY(0).yB - 4;
        this.actors.push(a);
        continue;
      }
      if (duty) {
        const st = STATIONS[duty];
        const n = (this._duty[duty] = (this._duty[duty] || 0) + 1) - 1;
        a.duty = duty; a.roam = !!st.roam;
        a.fighter = duty === 'fighter';
        a.miner = duty === 'miner'; a.biker = duty === 'biker' || duty === 'car'; a.rocket = duty === 'rocket';
        a.always = ['fighter', 'miner', 'biker', 'rocket', 'grower', 'photo', 'dome', 'float', 'coder', 'brew', 'car'].includes(duty); // these jobs are never on shift, they are out all day
        if (h.kind === 'dorm' && !a.always) { // off shift they sleep and hang around in their own room
          const lv = h.count > 8 ? 4 : 2;
          a.hx = this.bedX(L.DORM_X, Math.floor(h.slot / lv)) + 3 + rr() * 6;
          a.hy = this.modY(h.module).yB - 4;
          a.phase = rr() * 60;
        }
        a.y = G + 4 + (st.dy || 0);
        if (a.biker) { a.minX = 30; a.maxX = 720; }
        if (st.patrol) {
          a.minX = st.patrol[0]; a.maxX = st.patrol[1];
          a.x = a.minX + ((n * 53) % (a.maxX - a.minX));
          a.speed = 0.01 + rr() * 0.006; a.sw = rr() * 6;
        } else {
          a.x = st.x + st.step * n;
          a.static = !a.biker;
        }
        this.actors.push(a);
        continue;
      }
      if (h.kind === 'dorm') {
        const { yB } = this.modY(h.module);
        a.minX = L.DORM_X + 28; a.maxX = L.DORM_X + L.DORM_W - 12;
        const lv = h.count > 8 ? 4 : 2;
        a.x = this.bedX(L.DORM_X, Math.floor(h.slot / lv)) + 3 + rr() * 6;
        a.y = yB - 4;
        if (col.founder) { a.desk = true; a.static = true; a.x = L.DORM_X + 62; a.dir = 1; } // the founder lives at the command desk
      } else if (h.kind === 'camp') {
        const row = Math.floor(h.idx / 6);
        if (row > 2) continue;
        a.x = L.CAMP_X + 4 + (h.idx % 6) * 8; a.y = G + 4 + row * 8;
        a.static = true;
      } else if (h.kind === 'pod') {
        const { x, base } = this.podPos(h.idx);
        a.x = x + 12; a.y = base - 7; a.static = true; a.head = true;
      } else if (h.kind === 'apt') {
        const r = this.aptRect(h.idx);
        a.minX = r.x + 6; a.maxX = r.x + r.w - 12;
        a.x = r.x + 10 + rr() * 30; a.y = r.yB - 4;
      }
      this.actors.push(a);
    }
    // draw campers in front of dorm-dwellers ordering doesn't matter
  }

  makeLabels() {
    const { m, G } = this;
    const lb = [];
    lb.push({ x: L.BEACON_X, y: this.beaconFullTop - 10, text: `THE BEACON ${m.beacon}/${m.beaconMax}`, kind: 'area' });
    lb.push({ x: L.DEPOT_X + 36, y: G - 46, text: 'SUPPLY DEPOT', kind: 'area' });
    lb.push({ x: L.CAMP_X + 28, y: G - 28, text: m.campCount ? `CRATER CAMP · ${m.campCount}` : 'CRATER CAMP', kind: 'area' });
    lb.push({ x: L.TANK_X + 7, y: this.tankTop - 6, text: `O2 ${Math.round(m.oxygen)}%`, kind: 'o2' });
    lb.push({ x: L.DORM_X + L.DORM_W / 2, y: this.nextModule.y, text: `NEXT MODULE · ${m.nextProgress}/${m.followsPerModule} FOLLOWS`, kind: 'next' });
    lb.push({ x: L.PODS_X + (m.podCount * L.POD_GAP) / 2 - 4, y: G - 44, text: m.podsOpen ? 'PODS · WEEKLY TOP 10' : `PODS · OPEN AT ${m.podsUnlockAt} COLONISTS`, kind: 'area' });
    lb.push({ x: L.APT_X + L.APT_W / 2, y: G - L.APT_H * 2 - 18, text: m.aptsOpen ? 'APARTMENTS · ALL-TIME TOP 4' : `APARTMENTS · OPEN DAY ${m.aptsUnlockDay}`, kind: 'area' });
    for (let i = 0; i < m.modules; i++) {
      const { yT } = this.modY(i);
      lb.push({ x: L.DORM_X + 30, y: yT + 9, text: `M${i + 1} · ${m.moduleNames[i]}`, kind: 'module', align: 'left' });
    }
    (this.stalls || []).forEach((s, i) => {
      const shop = (m.shops || [])[i];
      lb.push({ x: s.x, y: s.y, text: shop ? shop.name : 'YOUR SHOP?', kind: 'shop' });
    });
    this.labels = lb;
  }

  // Positions the camera can fly to.
  spots() {
    const { G, m } = this;
    return {
      dorm: { x: L.DORM_X + L.DORM_W / 2, y: G - Math.min(m.modules, 3) * L.MOD_H / 2 - 10 },
      beacon: { x: L.BEACON_X, y: Math.min(this.beaconTop, G - 60) },
      module: (i) => ({ x: L.DORM_X + L.DORM_W / 2, y: this.modY(i).yT + L.MOD_H / 2 }),
    };
  }

  actorAt(wx, wy) {
    let best = null, bd = 1e9;
    for (const a of this.actors) {
      const top = a.y - 16;
      if (wx >= a.x - 2 && wx <= a.x + 10 && wy >= top - 2 && wy <= a.y + 1) {
        const d = Math.abs(wx - (a.x + 4)) + Math.abs(wy - (a.y - 8));
        if (d < bd) { bd = d; best = a; }
      }
    }
    return best;
  }

  findActor(col) { return this.actors.find((a) => a.c === col); }

  // Shooting stars: spawn at random, streak across the sky with a fading tail.
  drawMeteors(c, t, dt) {
    if (!this.meteors) { this.meteors = []; this.nextMeteor = t + 600; }
    if (t >= this.nextMeteor) {
      const burst = Math.random() < 0.15 ? 2 + Math.floor(Math.random() * 3) : 1;
      for (let i = 0; i < burst; i++) {
        const right = Math.random() < 0.7;
        const speed = 0.18 + Math.random() * 0.22;
        const ang = (18 + Math.random() * 22) * Math.PI / 180;
        this.meteors.push({
          x: right ? Math.random() * this.W * 0.7 : this.W * 0.3 + Math.random() * this.W * 0.7,
          y: Math.random() * (this.G * 0.45),
          vx: Math.cos(ang) * speed * (right ? 1 : -1),
          vy: Math.sin(ang) * speed,
          age: -i * 140,
          life: 700 + Math.random() * 700,
          len: 10 + Math.floor(Math.random() * 14),
          col: Math.random() < 0.8 ? PAL.star : Math.random() < 0.5 ? PAL.star3 : PAL.o2,
        });
      }
      this.nextMeteor = t + 900 + Math.random() * 2600;
    }
    const groundLimit = this.G - 30;
    this.meteors = this.meteors.filter((mt) => {
      mt.age += dt;
      if (mt.age < 0) return true;
      const hx = mt.x + mt.vx * mt.age, hy = mt.y + mt.vy * mt.age;
      if (mt.age > mt.life || hy > groundLimit) return false;
      const fade = 1 - mt.age / mt.life;
      const sp = Math.hypot(mt.vx, mt.vy);
      for (let i = 0; i < mt.len; i++) {
        const k = i / mt.len;
        c.globalAlpha = Math.max(0, (1 - k) * fade);
        P(c, hx - (mt.vx / sp) * i, hy - (mt.vy / sp) * i, i < 2 ? PAL.white : mt.col);
      }
      c.globalAlpha = fade;
      P(c, hx + 1, hy, PAL.white); P(c, hx, hy + 1, PAL.white);
      c.globalAlpha = 1;
      return true;
    });
  }

  frame(t, dt) {
    const c = this.bctx;
    const { m, G } = this;
    c.drawImage(this.bg, 0, 0);

    for (const s of this.twinkles) {
      const v = Math.sin(t * s.sp + s.ph);
      if (v > 0.55) {
        c.fillStyle = s.col; c.fillRect(s.x, s.y, 1, 1);
        if (v > 0.93) { c.globalAlpha = 0.5; c.fillRect(s.x - 1, s.y, 3, 1); c.fillRect(s.x, s.y - 1, 1, 3); c.globalAlpha = 1; }
      } else if (v < -0.5) { c.fillStyle = PAL.space[1]; c.fillRect(s.x, s.y, 1, 1); }
    }

    this.drawMeteors(c, t, dt);

    // beacon light
    const bx = L.BEACON_X;
    if (m.beacon >= m.beaconMax) {
      const pulse = (Math.sin(t / 300) + 1) / 2;
      c.globalAlpha = 0.25 + pulse * 0.35;
      for (let y = this.beaconTop - 14; y > 0; y -= 3) R(c, bx, y, 1, 2, PAL.o2);
      c.globalAlpha = 1;
      P(c, bx, this.beaconTop - 13, pulse > 0.5 ? PAL.white : PAL.o2);
    } else {
      R(c, bx, this.beaconTop - 10, 1, 2, (t % 1200) < 600 ? PAL.red : PAL.redD);
    }

    // dorm roof status light
    const low = m.oxygen <= 25;
    const blink = low ? (t % 500) < 250 : (t % 2400) < 1600;
    R(c, L.DORM_X + L.DORM_W - 16, this.dormTop - 6, 3, 2, blink ? (low ? PAL.red : PAL.green) : PAL.m1);
    if (low && blink) { c.globalAlpha = 0.25; R(c, L.TANK_X + 1, G - 68, 12, 62, PAL.red); c.globalAlpha = 1; }

    // actors
    this.tickChats(t, dt);
    this.bubbles = [];
    for (const a of this.actors) {
      if (a.chat) this.stepChat(a, t, dt);
      // people with an outdoor job work a shift (about 60%), the rest of the time they are in their bunk room
      if (a.hx != null) {
        const on = ((t / 1000) + a.phase) % 60 < 16; // out for 16 seconds, back inside for 44
        if (!on && !a.off) { a.stX = a.x; a.stY = a.y; a.x = a.hx; a.y = a.hy; a.off = true; a.frame = 0; a.chT = t; }
        else if (on && a.off) { a.x = a.stX; a.y = a.stY; a.off = false; a.chT = t; }
      }
      if (a.fighter) this.huntStep(a, t, dt);
      if (a.miner) this.digStep(a, t, dt);
      if (a.biker) this.bikeStep(a, t, dt);
      if (a.rocket) this.rocketStep(a, t);
      if (a.duty === 'float') this.floatStep(a, t);
      if (a.duty === 'car') a.say = ['', 'Mars is next.', '', '', 'Zero emissions.', ''][Math.floor(t / 2400) % 6];
      if (a.duty === 'coder') a.say = ['Compiling...', '', 'Bug found.', '', 'Base online.', ''][Math.floor(t / 2300) % 6];
      if (a.duty === 'brew') a.say = ['Brewing...', '', 'Needs more hops.', '', 'Cheers!', ''][Math.floor(t / 2300) % 6];
      if (a.duty === 'dome') a.say = ['Waste in. Fuel out.', '', '', `Shield: ${m.event ? m.event.pct : 100}%`, '', ''][Math.floor(t / 2500) % 6];
      if (a.roam && !a.off) a.y = G + 3 + Math.round(5 * (1 + Math.sin(t / 1500 + a.sw)));
      if (!a.static && !a.off && !a.chat && !a.always) {
        if (a.pause > 0) a.pause -= dt;
        else {
          a.x += a.dir * a.speed * dt;
          a.ft += dt;
          if (a.ft > 160) { a.ft = 0; a.frame ^= 1; }
          if (a.x < a.minX) { a.x = a.minX; a.dir = 1; }
          if (a.x > a.maxX) { a.x = a.maxX; a.dir = -1; }
          if (Math.random() < dt * 0.0006) { a.pause = 800 + Math.random() * 3500; a.frame = 0; if (Math.random() < 0.5) a.dir *= -1; }
        }
      }
      if (a.head) {
        // head and shoulders in the pod window
        R(c, a.x + 1, a.y - 9, 3, 1, a.lk.hair);
        R(c, a.x + 1, a.y - 8, 3, 2, a.lk.skin);
        P(c, a.x + 3, a.y - 7, '#111');
        R(c, a.x, a.y - 6, 5, 3, a.lk.suit);
      } else if (a.duty && !a.off) {
        if (a.chT != null) c.globalAlpha = Math.min(1, (t - a.chT) / 700);
        drawDuty(c, a, t);
        c.globalAlpha = 1;
      } else if (a.kind === 'camp') {
        drawSuited(c, a.x, a.y, a.lk, (Math.floor(t / 600 + a.x) % 2));
      } else {
        if (a.off && a.chT != null) c.globalAlpha = Math.min(1, (t - a.chT) / 700);
        drawPerson(c, a.x, a.y, a.lk, a.dir, a.pause > 0 ? 0 : a.frame, a.c.founder);
        c.globalAlpha = 1;
      }
      if (a.say) this.bubbles.push({ x: a.x + 4, y: a.y - 18, text: a.say });
      if (a.desk) {
        const line = DESK_LINES[Math.floor(t / 7000) % DESK_LINES.length];
        if ((t % 7000) < 5200) this.bubbles.push({ x: a.x + 4, y: a.y - 18, text: line });
      }
      if (a.chat && a.chat.talking) {
        const idx = Math.floor((t - a.chat.t0) / 2400), speaker = idx % 2 === 0 ? a.chat.leader : a.chat.leader.chat.partner;
        if (speaker === a) {
          const lines = a.chat.leader.therapist ? (a === a.chat.leader ? THERAPY : PATIENT) : SMALLTALK;
          this.bubbles.push({ x: a.x + 4, y: a.y - 18, text: lines[(idx + (a.c.name || '').length) % lines.length] });
        }
      }
      if (a.fighter) this.drawHuntAlien(c, a, t);
      if (a === this.selected) {
        const by = (a.head ? a.y - 18 : a.y - 20) - (Math.floor(t / 250) % 2);
        R(c, a.x, by - 2, 8, 1, PAL.warn); R(c, a.x + 1, by - 1, 6, 1, PAL.warn); R(c, a.x + 3, by, 2, 1, PAL.warn);
      }
    }
    this.drawEvent(c, t, dt);
  }
}
