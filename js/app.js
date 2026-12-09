import { World, L, PAL, mulberry } from './world.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const cleanHandle = (h) => String(h || '').trim().replace(/^@/, '').replace(/[^A-Za-z0-9._]/g, '').slice(0, 30);
const igUrl = (h) => `https://www.instagram.com/${cleanHandle(h)}/`;

const DEMO = new URLSearchParams(location.search).has('demo');

const DEFAULT_RULES = {
  followsPerModule: 20,
  bunksPerModule: 6,
  sharesPerCanister: 10,
  canisterOxygen: 5,
  beaconSegments: 20,
  beaconPointsPerSegment: 100,
  podsUnlockAt: 50,
  pods: 10,
  apartmentsUnlockDay: 14,
  apartments: 4,
  maxModules: 30,
};

const MODULE_NAMES = ['COMMAND', 'BUNK ROOM', 'MESS HALL', 'GREENHOUSE', 'LAB', 'RADIO ROOM', 'WORKSHOP', 'MED BAY', 'GYM', 'OBSERVATORY', 'ARCADE', 'LIBRARY'];

const LEVELS = [['CADET', 0], ['TECHNICIAN', 20], ['SPECIALIST', 45], ['COMMANDER', 80], ['LEGEND', 140]];

const POINTS = [
  ['+10', 'Moving in (once)'],
  ['+10', 'Comment on a post'],
  ['+5', 'Extra comment, same post'],
  ['+3', 'Each like on your comment'],
  ['+15', 'Most-liked comment of the day'],
  ['+20', 'Mention a friend in your comment'],
  ['+25', 'Recruit a friend who moves in'],
  ['+30', 'Post your bunk on your story'],
  ['+30', 'Tag a Supply Depot shop'],
];

function levelOf(p) {
  let cur = LEVELS[0], next = null;
  for (let i = 0; i < LEVELS.length; i++) if (p >= LEVELS[i][1]) { cur = LEVELS[i]; next = LEVELS[i + 1] || null; }
  return { name: cur[0], min: cur[1], next };
}

// ---- data ------------------------------------------------------------------
async function loadData() {
  if (DEMO) return makeDemo();
  const res = await fetch(`data/colony.json?v=${Date.now()}`);
  if (!res.ok) throw new Error('Could not load colony data');
  return res.json();
}

function buildModel(d) {
  const R = { ...DEFAULT_RULES, ...(d.rules || {}) };
  const cols = (d.colonists || []).map((c, i) => ({
    ...c,
    handle: cleanHandle(c.handle),
    role: String(c.role || 'Colonist').slice(0, 40),
    fact: String(c.fact || '').slice(0, 140),
    joined: Number(c.joined) || 0,
    points: { week: Number(c.points?.week) || 0, all: Number(c.points?.all) || 0 },
    idx: i,
    home: null,
  })).filter((c) => c.handle);
  const founder = cols.find((c) => c.founder) || null;
  const residents = cols.filter((c) => !c.founder);
  const followers = Number(d.stats?.followers) || 0;
  const shares = Number(d.stats?.shares) || 0;
  const modules = Math.max(1, Math.min(R.maxModules, 1 + Math.floor(followers / R.followsPerModule)));
  const colonyPoints = residents.reduce((s, c) => s + c.points.all, 0);
  const beacon = Math.min(R.beaconSegments, Math.floor(colonyPoints / R.beaconPointsPerSegment));
  const day = Number(d.day) || 0;
  const podsOpen = residents.length >= R.podsUnlockAt;
  const aptsOpen = day >= R.apartmentsUnlockDay;

  const tie = (a, b) => a.joined - b.joined || a.idx - b.idx;
  const byAll = [...residents].sort((a, b) => b.points.all - a.points.all || b.points.week - a.points.week || tie(a, b));
  const byWeek = [...residents].sort((a, b) => b.points.week - a.points.week || b.points.all - a.points.all || tie(a, b));

  const taken = new Set();
  if (aptsOpen) byAll.filter((c) => c.points.all > 0).slice(0, R.apartments).forEach((c, i) => { c.home = { kind: 'apt', idx: i }; taken.add(c); });
  if (podsOpen) byWeek.filter((c) => !taken.has(c) && c.points.week > 0).slice(0, R.pods).forEach((c, i) => { c.home = { kind: 'pod', idx: i }; taken.add(c); });

  const cap = modules * R.bunksPerModule;
  const dormers = [founder, ...[...residents].sort(tie).filter((c) => !taken.has(c))].filter(Boolean);
  let slot = 0, camp = 0;
  for (const c of dormers) {
    if (slot < cap) { c.home = { kind: 'dorm', module: Math.floor(slot / R.bunksPerModule), slot: slot % R.bunksPerModule }; slot++; }
    else c.home = { kind: 'camp', idx: camp++ };
  }

  const moduleNames = Array.from({ length: modules }, (_, i) => String((d.moduleNames || [])[i] || MODULE_NAMES[i % MODULE_NAMES.length] + (i >= MODULE_NAMES.length ? ` ${Math.floor(i / MODULE_NAMES.length) + 1}` : '')).toUpperCase().slice(0, 18));

  // arrivals grouped by day, newest first
  const byDay = new Map();
  for (const c of [...residents].sort(tie)) {
    if (!byDay.has(c.joined)) byDay.set(c.joined, []);
    byDay.get(c.joined).push(c);
  }
  const arrivals = [...byDay.entries()].sort((a, b) => b[0] - a[0]).map(([d, list]) => ({ day: d, list }));

  const rankWeek = new Map(byWeek.map((c, i) => [c, i + 1]));
  const rankAll = new Map(byAll.map((c, i) => [c, i + 1]));

  return {
    d, R, cols, founder, residents, byAll, byWeek, rankWeek, rankAll,
    name: d.name || 'Moon Colony',
    handle: cleanHandle(d.handle),
    day, followers, shares, modules, moduleNames,
    canisters: Math.floor(shares / R.sharesPerCanister),
    oxygen: Math.max(0, Math.min(100, Number(d.oxygen?.level ?? 100))),
    dailyDrop: Number(d.oxygen?.dailyDrop ?? 5),
    colonyPoints, beacon, beaconMax: R.beaconSegments,
    beaconNext: colonyPoints % R.beaconPointsPerSegment,
    arrivals,
    newToday: day > 0 ? (byDay.get(day) || []) : [],
    podsOpen, podCount: R.pods, podsUnlockAt: R.podsUnlockAt,
    aptsOpen, aptsUnlockDay: R.apartmentsUnlockDay,
    campCount: camp,
    followsPerModule: R.followsPerModule,
    nextProgress: followers % R.followsPerModule,
    shops: (d.shops || []).slice(0, 3).map((s) => ({ name: String(s.name || '').toUpperCase().slice(0, 16), handle: cleanHandle(s.handle), sponsor: !!s.sponsor })),
    history: d.history || [],
    log: d.log || [],
  };
}

function homeText(m, c) {
  const h = c.home;
  if (!h) return '—';
  if (h.kind === 'dorm') return `Bunk ${h.slot + 1} · M${h.module + 1} ${m.moduleNames[h.module]}`;
  if (h.kind === 'pod') return `Pod ${h.idx + 1}`;
  if (h.kind === 'apt') return `Apartment ${h.idx + 1}`;
  return 'Crater Camp (no bunk yet)';
}

function homeShort(m, c) {
  const h = c.home;
  if (!h) return '';
  if (h.kind === 'dorm') return `M${h.module + 1} · ${m.moduleNames[h.module].toLowerCase()}`;
  if (h.kind === 'pod') return `pod ${h.idx + 1}`;
  if (h.kind === 'apt') return `apartment ${h.idx + 1}`;
  return 'crater camp';
}

// ---- demo data (only with ?demo) --------------------------------------------
function makeDemo() {
  const r = mulberry(42);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const A = ['luna', 'nova', 'orbit', 'crater', 'astro', 'zed', 'kai', 'mira', 'juno', 'vega', 'rex', 'pix', 'sol', 'tess', 'ozzy', 'remy', 'iris', 'dex', 'nico', 'yuki', 'omar', 'ana', 'leo', 'zara', 'ivo', 'maya', 'theo', 'ravi', 'sana', 'eli'];
  const B = ['_x', '.exe', '_moon', '_07', '', '_z', '.dev', '_88', '.wav', '_ok', '.png', '_2049', '__'];
  const roles = ['Engineer', 'Botanist', 'Medic', 'Pilot', 'Chef', 'DJ', 'Geologist', 'Mechanic', 'Radio operator', 'Astronomer', 'Barber', 'Security', 'Philosopher', 'Space lawyer', 'Potato farmer', 'Cat sitter', 'Rover driver', 'Welder', 'Artist', 'Janitor', 'Teacher', 'Poet', 'Plumber', 'Baker'];
  const facts = ['Can hold breath for 2 minutes.', 'Brought a cactus.', 'Has never seen snow.', 'Afraid of the dark side.', 'Collects moon rocks.', 'Speaks four languages.', 'Makes the best noodles.', 'Snores in zero g.', 'Once fixed a toaster with a spoon.', 'Here for the view.', 'Plays bass.', 'Knows every star name.'];
  const used = new Set();
  const colonists = [{ handle: 'mooncolony01', role: 'Commander', fact: 'Landed first. Talks to the plants.', joined: 0, founder: true, points: { week: 0, all: 0 } }];
  for (let i = 0; i < 60; i++) {
    let h;
    do { h = pick(A) + pick(B) + (r() < 0.3 ? Math.floor(r() * 90 + 10) : ''); } while (used.has(h));
    used.add(h);
    const joined = 1 + Math.floor(Math.pow(r(), 0.7) * 14);
    const all = 3 + Math.floor(r() * 10) + (r() < 0.1 ? 40 + Math.floor(r() * 110) : 0) + Math.floor((15 - joined) * r());
    const week = Math.min(all, Math.floor(all * (0.3 + r() * 0.6)));
    colonists.push({ handle: h, role: pick(roles), fact: pick(facts), joined, points: { week, all } });
  }
  const history = [];
  let f = 0, s = 0, o = 100;
  for (let day = 0; day <= 15; day++) {
    if (day > 0) { f += 3 + Math.floor(r() * 12) + day; s += Math.floor(r() * 7); o = 100 - day * 5 + Math.floor(s / 10) * 5; }
    history.push({ day, followers: f, oxygen: Math.max(0, o), colonists: 1 + colonists.filter((c) => !c.founder && c.joined <= day).length });
  }
  const last = history[history.length - 1];
  return {
    name: 'Moon Colony 01',
    handle: 'mooncolony01',
    season: 1,
    day: 15,
    stats: { followers: last.followers > 180 ? 130 : last.followers, shares: s },
    oxygen: { level: last.oxygen, dailyDrop: 5 },
    colonists,
    history,
    shops: [{ name: 'Orbit Coffee', handle: 'demo.shop', sponsor: true }],
    log: [
      { day: 15, text: 'Apartments opened. Four colonists moved in.' },
      { day: 12, text: 'Pods opened at 50 colonists.' },
      { day: 9, text: 'A dust storm cut power for an hour. The greenhouse survived.' },
      { day: 1, text: 'Landing day. One module. One colonist.' },
    ],
  };
}

// ---- state -----------------------------------------------------------------
const world = new World();
let M = null;
const state = { tab: 'join', sel: null, rankMode: 'week', rankFilter: 'all', msg: '' };

const cv = $('#world');
const ctx = cv.getContext('2d');
let dpr = 1, vw = 1, vh = 1;
const cam = { x: 400, y: 300, z: 3 };
let anim = null;

function minZoom() { return Math.min(vw / world.W, vh / world.H) * 0.92; }
function clampCam() {
  cam.z = Math.max(minZoom(), Math.min(9, cam.z));
  const hw = vw / cam.z / 2, hh = vh / cam.z / 2;
  cam.x = hw * 2 >= world.W ? world.W / 2 : Math.max(hw, Math.min(world.W - hw, cam.x));
  // when the view is taller than the world, pin the ground to the bottom and let space fill the top
  cam.y = hh * 2 >= world.H ? world.H - hh : Math.max(hh, Math.min(world.H - hh, cam.y));
}

function resize() {
  const r = cv.getBoundingClientRect();
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  vw = Math.max(1, r.width); vh = Math.max(1, r.height);
  cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
  if (world.W) clampCam();
}

function flyTo(x, y, z, ms = 700) {
  anim = { from: { ...cam }, to: { x, y, z: z ?? cam.z }, t0: performance.now(), ms };
}

function view() {
  const sw = vw / cam.z, sh = vh / cam.z;
  return { sx: cam.x - sw / 2, sy: cam.y - sh / 2, sw, sh };
}

function toWorld(px, py) { const v = view(); return { x: v.sx + px / cam.z, y: v.sy + py / cam.z }; }
function toScreen(wx, wy) { const v = view(); return { x: (wx - v.sx) * cam.z, y: (wy - v.sy) * cam.z }; }

function fitAll() { flyTo(world.W / 2, world.H / 2, minZoom() / 0.92 * 0.98); }
function focusDorm() {
  const s = world.spots().dorm;
  const z = Math.min(vw / 300, vh / Math.max(150, Math.min(M.modules, 3) * L.MOD_H + 110));
  flyTo(s.x, s.y, Math.max(2, z));
}

// ---- rendering -------------------------------------------------------------
let last = performance.now();
function loop(now) {
  const dt = Math.min(50, now - last); last = now;
  if (anim) {
    const k = Math.min(1, (now - anim.t0) / anim.ms);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    cam.x = anim.from.x + (anim.to.x - anim.from.x) * e;
    cam.y = anim.from.y + (anim.to.y - anim.from.y) * e;
    cam.z = anim.from.z + (anim.to.z - anim.from.z) * e;
    if (k >= 1) anim = null;
    clampCam();
  }
  world.frame(now, dt);
  draw();
  requestAnimationFrame(loop);
}

function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = PAL.space[0];
  ctx.fillRect(0, 0, cv.width, cv.height);
  const v = view();
  const gy = (world.G - v.sy) * cam.z * dpr;
  ctx.fillStyle = PAL.g2;
  ctx.fillRect(0, Math.max(0, gy), cv.width, cv.height);
  const sx0 = Math.max(0, v.sx), sy0 = Math.max(0, v.sy);
  const sx1 = Math.min(world.W, v.sx + v.sw), sy1 = Math.min(world.H, v.sy + v.sh);
  if (sx1 > sx0 && sy1 > sy0) {
    const k = cam.z * dpr;
    ctx.drawImage(world.buf, sx0, sy0, sx1 - sx0, sy1 - sy0,
      Math.round((sx0 - v.sx) * k), Math.round((sy0 - v.sy) * k),
      Math.round((sx1 - sx0) * k), Math.round((sy1 - sy0) * k));
  }
  drawLabels();
}

function tag(text, x, y, opts = {}) {
  const size = opts.size || 10;
  ctx.font = `${opts.weight || 600} ${size}px "Space Grotesk", system-ui, sans-serif`;
  const w = Math.ceil(ctx.measureText(text).width) + 10;
  const h = size + 8;
  let lx = opts.align === 'left' ? x : x - w / 2;
  const ly = y - h / 2;
  if (lx + w < 0 || lx > vw || ly + h < 0 || ly > vh) return;
  ctx.fillStyle = opts.bg || 'rgba(5,6,15,0.78)';
  ctx.fillRect(Math.round(lx), Math.round(ly), w, h);
  if (opts.border) { ctx.strokeStyle = opts.border; ctx.lineWidth = 1; ctx.strokeRect(Math.round(lx) + 0.5, Math.round(ly) + 0.5, w - 1, h - 1); }
  ctx.fillStyle = opts.color || '#e6ecff';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, Math.round(lx + 5), Math.round(y + 1));
}

function drawLabels() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const z = cam.z;
  for (const lb of world.labels) {
    const p = toScreen(lb.x, lb.y);
    if (lb.kind === 'module') { if (z >= 2.6) tag(lb.text, p.x, p.y, { size: 11, align: 'left', color: '#aab4e0', bg: 'rgba(5,6,15,0.6)' }); continue; }
    if (lb.kind === 'shop') { if (z >= 3) tag(lb.text, p.x, p.y, { size: 11, color: lb.text === 'YOUR SHOP?' ? '#ffd23d' : '#ffffff' }); continue; }
    if (z < 1.1) continue;
    const big = z >= 2 ? 13 : 12;
    if (lb.kind === 'o2') tag(lb.text, p.x, p.y, { size: big, weight: 700, color: M.oxygen > 50 ? PAL.o2 : M.oxygen > 25 ? PAL.warn : PAL.red });
    else if (lb.kind === 'next') tag(lb.text, p.x, p.y, { size: big, weight: 700, color: '#ffd23d', bg: 'rgba(5,6,15,0.75)' });
    else tag(lb.text, p.x, p.y, { size: big, color: '#dfe5ff' });
  }
  const showAll = z >= 3.2;
  for (const a of world.actors) {
    const isSel = a === world.selected, isHover = a === world.hover;
    const isNew = !a.c.founder && M.day > 0 && a.c.joined === M.day;
    if (!showAll && !isSel && !isHover && !(isNew && z >= 1.8)) continue;
    const head = a.y - 10;
    const stagger = a.kind === 'dorm' && a.c.home.slot % 2 ? 14 : 0;
    const p = toScreen(a.x + 2.5, head);
    const text = (isNew ? 'NEW · @' : '@') + a.c.handle;
    tag(text, p.x, p.y - 14 - stagger - (isSel ? 12 : 0), {
      size: isSel ? 14 : 12,
      weight: isSel ? 700 : 600,
      color: isSel ? '#05060f' : isNew ? '#05060f' : a.c.founder ? '#ffd23d' : '#ffffff',
      bg: isSel ? '#ffd23d' : isNew ? '#5bd46a' : 'rgba(5,6,15,0.78)',
    });
  }
}

// ---- input -----------------------------------------------------------------
const ptrs = new Map();
let drag = null, pinch = null;

cv.addEventListener('pointerdown', (e) => {
  cv.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  anim = null;
  if (ptrs.size === 1) drag = { x: e.offsetX, y: e.offsetY, cx: cam.x, cy: cam.y, moved: 0 };
  if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: cam.z };
    drag = null;
  }
});

cv.addEventListener('pointermove', (e) => {
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  if (pinch && ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, pinch.z * (d / pinch.d));
    return;
  }
  if (drag) {
    const dx = e.offsetX - drag.x, dy = e.offsetY - drag.y;
    drag.moved = Math.max(drag.moved, Math.abs(dx) + Math.abs(dy));
    cam.x = drag.cx - dx / cam.z; cam.y = drag.cy - dy / cam.z;
    clampCam();
    return;
  }
  const w = toWorld(e.offsetX, e.offsetY);
  const a = world.actorAt(w.x, w.y);
  world.hover = a;
  cv.style.cursor = a ? 'pointer' : 'grab';
});

function endPtr(e) {
  const wasDrag = drag && drag.moved < 6 && ptrs.size === 1;
  ptrs.delete(e.pointerId);
  if (ptrs.size < 2) pinch = null;
  if (wasDrag) {
    const w = toWorld(e.offsetX, e.offsetY);
    const a = world.actorAt(w.x, w.y);
    if (a) select(a.c, false);
  }
  if (ptrs.size === 0) drag = null;
}
cv.addEventListener('pointerup', endPtr);
cv.addEventListener('pointercancel', endPtr);

function zoomAt(px, py, z) {
  const w = toWorld(px, py);
  cam.z = Math.max(minZoom(), Math.min(9, z));
  cam.x = w.x - (px - vw / 2) / cam.z;
  cam.y = w.y - (py - vh / 2) / cam.z;
  clampCam();
}

cv.addEventListener('wheel', (e) => {
  e.preventDefault();
  anim = null;
  zoomAt(e.offsetX, e.offsetY, cam.z * Math.exp(-e.deltaY * 0.0015));
}, { passive: false });

// ---- selection -------------------------------------------------------------
function select(c, fly = true) {
  state.sel = c;
  const a = c ? world.findActor(c) : null;
  world.selected = a;
  if (a && fly) flyTo(a.x + 2, a.y - 14, Math.max(cam.z, 4.5));
  setTab('bunk');
  openSheet(true);
}

function search(q) {
  q = String(q || '').trim();
  state.msg = '';
  if (!q) return;
  const n = Number(q.replace(/^m/i, ''));
  if (Number.isInteger(n) && n > 0) {
    if (n <= M.modules) { const s = world.spots().module(n - 1); flyTo(s.x, s.y, Math.max(cam.z, 3.4)); state.sel = null; world.selected = null; }
    else state.msg = `Module ${n} isn't built yet. ${M.followsPerModule - M.nextProgress} more follows build the next one.`;
    renderTab();
    return;
  }
  const h = cleanHandle(q).toLowerCase();
  const c = M.cols.find((cc) => cc.handle.toLowerCase() === h) || M.cols.find((cc) => cc.handle.toLowerCase().includes(h));
  if (c) {
    select(c);
    try { localStorage.setItem(DEMO ? 'mc_handle_demo' : 'mc_handle', c.handle); } catch {}
  } else { state.msg = `@${h} isn't in the colony yet. Comment your name, a job and one fact on the latest post to move in.`; renderTab(); }
}

// ---- panel -----------------------------------------------------------------
function setTab(t) {
  state.tab = t;
  document.querySelectorAll('.tab').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
  renderTab();
}

function openSheet(open) {
  const p = $('#panel');
  p.classList.toggle('collapsed', !open);
  $('#sheet-toggle').setAttribute('aria-expanded', String(open));
  requestAnimationFrame(resize);
}

function bar(v, max, color = 'var(--accent)') {
  const pct = max > 0 ? Math.max(0, Math.min(100, (v / max) * 100)) : 0;
  return `<div class="bar"><i style="width:${pct}%;background:${color}"></i></div>`;
}

function moveInLine() {
  return `<p class="hint">Comment your name, a job and one fact on <a href="${igUrl(M.handle)}" target="_blank" rel="noopener">@${esc(M.handle)}</a>'s latest post to move in.</p>`;
}

function rankRow(c, i, mode) {
  const pts = mode === 'all' ? c.points.all : c.points.week;
  return `<button class="row" data-h="${esc(c.handle)}"><span class="n">${i}</span><span class="who"><b>@${esc(c.handle)}</b><small>${esc(c.role.toUpperCase())} · ${esc(homeShort(M, c))}</small></span><span class="pts">${pts}</span></button>`;
}

function cardHtml(c) {
  const lv = levelOf(c.points.all);
  const nextTxt = lv.next ? `${lv.next[1] - c.points.all} pts to ${lv.next[0]}` : 'Top level';
  const rank = c.founder ? 'FOUNDER' : `#${M.rankWeek.get(c)} THIS WEEK · #${M.rankAll.get(c)} ALL TIME`;
  return `<div class="card">
    <div class="card-top"><a class="handle" href="${igUrl(c.handle)}" target="_blank" rel="noopener">@${esc(c.handle)}</a><span class="lvl">${c.founder ? '★ FOUNDER' : lv.name}</span></div>
    <div class="role">${esc(c.role.toUpperCase())}</div>
    ${c.fact ? `<p class="fact">“${esc(c.fact)}”</p>` : ''}
    <dl class="kv">
      <dt>HOME</dt><dd>${esc(homeText(M, c))}</dd>
      <dt>RANK</dt><dd>${rank}</dd>
      <dt>POINTS</dt><dd>${c.points.week} this week · ${c.points.all} all time</dd>
      <dt>ARRIVED</dt><dd>Day ${c.joined}</dd>
    </dl>
    ${c.founder ? '' : `${bar(c.points.all - lv.min, lv.next ? lv.next[1] - lv.min : 1)}<small class="dim">${nextTxt}</small>`}
    ${c.home?.kind === 'camp' ? `<p class="hint warn">No bunk yet. Every ${M.followsPerModule} follows builds a module with ${M.R.bunksPerModule} new bunks.</p>` : ''}
  </div>`;
}

function tabBunk() {
  const busiest = Array.from({ length: M.modules }, (_, i) => ({ i, n: M.cols.filter((c) => c.home?.kind === 'dorm' && c.home.module === i).length }))
    .sort((a, b) => b.n - a.n).slice(0, 4);
  return `
    <form id="find" class="find" autocomplete="off">
      <input id="q" name="q" placeholder="@handle or module number" aria-label="Your handle or a module number" value="">
      <button class="btn primary" type="submit">FLY THERE</button>
    </form>
    ${state.msg ? `<p class="hint warn">${esc(state.msg)}</p>` : ''}
    ${state.sel ? cardHtml(state.sel) : '<p class="hint">Type your handle to fly to your bunk, or tap anyone in the colony.</p>'}
    <h3>BUSIEST MODULES</h3>
    <div class="chips">${busiest.map((b) => `<button class="chip" data-mod="${b.i + 1}">M${b.i + 1} · ${b.n}</button>`).join('')}</div>
    <a class="btn wide" href="${igUrl(M.handle)}" target="_blank" rel="noopener">＋ PUT MY SHOP IN THE SUPPLY DEPOT</a>
    ${moveInLine()}`;
}

function tabRanking() {
  const mode = state.rankMode;
  let list = mode === 'all' ? M.byAll : M.byWeek;
  const f = state.rankFilter;
  if (f !== 'all') list = list.filter((c) => f === 'apt' ? c.home?.kind === 'apt' : f === 'pod' ? c.home?.kind === 'pod' : f === 'camp' ? c.home?.kind === 'camp' : c.home?.kind === 'dorm' && c.home.module === Number(f));
  const opts = [['all', 'Everyone'], ...(M.aptsOpen ? [['apt', 'Apartments']] : []), ...(M.podsOpen ? [['pod', 'Pods']] : []), ...M.moduleNames.map((n, i) => [String(i), `M${i + 1} · ${n.toLowerCase()}`]), ...(M.campCount ? [['camp', 'Crater camp']] : [])];
  return `
    <div class="seg"><button class="segb" data-rank="week" aria-pressed="${mode === 'week'}">THIS WEEK</button><button class="segb" data-rank="all" aria-pressed="${mode === 'all'}">ALL TIME</button></div>
    <select id="rank-filter" aria-label="Filter by home">${opts.map(([v, t]) => `<option value="${v}" ${v === f ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
    <div class="list">${list.length ? list.slice(0, 100).map((c, i) => rankRow(c, i + 1, mode)).join('') : '<p class="hint">Nobody here yet.</p>'}</div>
    ${list.length ? '' : moveInLine()}`;
}

function tabCouncil() {
  const council = M.byWeek.filter((c) => c.points.week > 0).slice(0, 5);
  const leaders = M.moduleNames.map((n, i) => {
    const best = M.byWeek.find((c) => c.home?.kind === 'dorm' && c.home.module === i && c.points.week > 0);
    return best ? { n, i, c: best } : null;
  }).filter(Boolean);
  return `
    ${M.founder ? `<h3>FOUNDER</h3><button class="row" data-h="${esc(M.founder.handle)}"><span class="n">★</span><span class="who"><b>@${esc(M.founder.handle)}</b><small>${esc(M.founder.role.toUpperCase())} · M1</small></span></button>` : ''}
    <h3>COLONY COUNCIL · THIS WEEK</h3>
    <p class="hint">The top 5 colonists by this week's points. The council breaks ties when the comments are split.</p>
    <div class="list">${council.length ? council.map((c, i) => rankRow(c, i + 1, 'week')).join('') : '<p class="hint">Empty. The first colonists to score take the seats.</p>'}</div>
    <h3>MODULE LEADERS</h3>
    <p class="hint">Most points this week in each module. Leaders name their module.</p>
    <div class="list">${leaders.length ? leaders.map((l) => `<button class="row" data-h="${esc(l.c.handle)}"><span class="n">M${l.i + 1}</span><span class="who"><b>@${esc(l.c.handle)}</b><small>leader · ${esc(l.n.toLowerCase())}</small></span><span class="pts">${l.c.points.week}</span></button>`).join('') : '<p class="hint">No leaders yet.</p>'}</div>`;
}

function chartLine(hist, key, color, maxY) {
  if (hist.length < 2) return '<p class="hint">The chart starts after day 1.</p>';
  const W = 300, H = 90, pad = 4;
  const maxD = hist[hist.length - 1].day || 1;
  const my = maxY || Math.max(1, ...hist.map((h) => h[key] || 0));
  const X = (d) => pad + (d / maxD) * (W - pad * 2);
  const Y = (v) => H - pad - (v / my) * (H - pad * 2);
  let d = '';
  hist.forEach((h, i) => { const x = Math.round(X(h.day)), y = Math.round(Y(h[key] || 0)); d += i === 0 ? `M${x} ${y}` : ` H${x} V${y}`; });
  const grid = [0.25, 0.5, 0.75].map((g) => `<line x1="0" x2="${W}" y1="${Math.round(Y(my * g))}" y2="${Math.round(Y(my * g))}" stroke="#1f2547" />`).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges" role="img" aria-label="${key} by day">${grid}<path d="${d}" fill="none" stroke="${color}" stroke-width="2"/></svg>
    <div class="axis"><span>DAY 0</span><span>MAX ${my}</span><span>DAY ${maxD}</span></div>`;
}

function chartBars(hist, key, color) {
  if (!hist.length) return '';
  const W = 300, H = 90;
  const my = Math.max(1, ...hist.map((h) => h[key] || 0));
  const bw = Math.max(2, Math.floor(W / hist.length) - 2);
  const bars = hist.map((h, i) => { const bh = Math.round(((h[key] || 0) / my) * (H - 6)); return `<rect x="${i * (bw + 2)}" y="${H - bh}" width="${bw}" height="${bh}" fill="${color}"/>`; }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges" role="img" aria-label="${key} by day">${bars}</svg>
    <div class="axis"><span>DAY ${hist[0].day}</span><span>MAX ${my}</span><span>DAY ${hist[hist.length - 1].day}</span></div>`;
}

function tabData() {
  const daysLeft = M.dailyDrop > 0 ? Math.floor(M.oxygen / M.dailyDrop) : '∞';
  const o2col = M.oxygen > 50 ? 'var(--o2)' : M.oxygen > 25 ? 'var(--warn)' : 'var(--red)';
  const roles = {};
  M.residents.forEach((c) => { const k = c.role.toLowerCase(); roles[k] = (roles[k] || 0) + 1; });
  const roleList = Object.entries(roles).sort((a, b) => b[1] - a[1]).slice(0, 16);
  return `
    <div class="stats">
      <div><b>${M.followers}</b><small>FOLLOWERS</small></div>
      <div><b>${M.shares}</b><small>SHARES</small></div>
      <div><b>${M.canisters}</b><small>O2 CANISTERS</small></div>
      <div><b style="color:${o2col}">${Math.round(M.oxygen)}%</b><small>OXYGEN</small></div>
      <div><b>${daysLeft}</b><small>DAYS OF AIR</small></div>
      <div><b>${M.residents.length}</b><small>COLONISTS</small></div>
    </div>
    <h3>NEXT MODULE</h3>
    ${bar(M.nextProgress, M.followsPerModule)}<small class="dim">${M.nextProgress} / ${M.followsPerModule} follows · ${M.followsPerModule - M.nextProgress} to module ${M.modules + 1}</small>
    <h3>THE BEACON</h3>
    ${bar(M.beacon, M.beaconMax, 'var(--o2)')}<small class="dim">${M.beacon} / ${M.beaconMax} segments · ${M.colonyPoints} colony points · finish it to call Earth</small>
    <h3>UNLOCKS</h3>
    ${bar(Math.min(M.residents.length, M.podsUnlockAt), M.podsUnlockAt, 'var(--pink)')}<small class="dim">${M.podsOpen ? 'Pods are open: weekly top 10 move out of the dorm' : `Pods open at ${M.podsUnlockAt} colonists (${M.residents.length} now)`}</small>
    ${bar(Math.min(M.day, M.aptsUnlockDay), M.aptsUnlockDay, 'var(--pink)')}<small class="dim">${M.aptsOpen ? 'Apartments are open: all-time top 4 live there' : `Apartments open on day ${M.aptsUnlockDay} (day ${M.day} now)`}</small>
    <h3>OXYGEN BY DAY</h3>
    ${chartLine(M.history, 'oxygen', '#4de1ff', 100)}
    <h3>FOLLOWERS BY DAY</h3>
    ${chartBars(M.history, 'followers', '#ffd23d')}
    <h3>JOBS IN THE COLONY</h3>
    <div class="jobs">${roleList.length ? roleList.map(([r, n]) => `<span>${esc(r)}<b>${n}</b></span>`).join('') : '<p class="hint">No jobs yet.</p>'}</div>
    <h3>LOG</h3>
    <div class="log">${M.log.length ? M.log.map((l) => `<p><b>Day ${esc(l.day)}.</b> ${esc(l.text)}</p>`).join('') : '<p class="hint">Nothing yet.</p>'}</div>`;
}

const TEMPLATE = 'Maya · Botanist · I can grow tomatoes anywhere';

function arrivalsHtml(limitDays = 5) {
  const groups = M.arrivals.slice(0, limitDays);
  if (!groups.length) return '<p class="hint">Nobody yet. The first comment moves in tomorrow.</p>';
  return groups.map((g) => {
    const shown = g.list.slice(0, 40);
    const more = g.list.length - shown.length;
    return `<div class="day-group">
      <div class="day-head">${g.day === M.day ? 'TODAY · ' : ''}DAY ${g.day} · ${g.list.length} moved in</div>
      <div class="chips">${shown.map((c) => `<button class="chip ${g.day === M.day ? 'new' : ''}" data-h="${esc(c.handle)}">@${esc(c.handle)}</button>`).join('')}${more > 0 ? `<span class="chip">+${more} more</span>` : ''}</div>
    </div>`;
  }).join('');
}

function tabJoin() {
  const R = M.R;
  const per = M.followsPerModule;
  const bunks = M.modules * R.bunksPerModule;
  const inBunks = M.cols.filter((c) => c.home?.kind === 'dorm').length;
  const daysLeft = M.dailyDrop > 0 ? Math.floor(M.oxygen / M.dailyDrop) : '∞';
  const o2col = M.oxygen > 50 ? 'var(--o2)' : M.oxygen > 25 ? 'var(--warn)' : 'var(--red)';
  const ig = `<a href="${igUrl(M.handle)}" target="_blank" rel="noopener">@${esc(M.handle)}</a>`;
  return `
    <h2>Join the colony</h2>
    <p class="lead">A base on the moon, built only by the people who follow it. Three steps and you live here.</p>
    <div class="steps">
      <div class="step"><span class="num">1</span><div><b>Follow ${ig}</b><p>Every follow adds one wall panel. ${per} panels finish a new module with ${R.bunksPerModule} bunks.</p></div></div>
      <div class="step"><span class="num">2</span><div><b>Comment on the latest post</b><p>Write your name, a job and one fact. You move in the next day.</p>
        <div class="template"><code>${esc(TEMPLATE)}</code><button data-copy="${esc(TEMPLATE)}">COPY</button></div></div></div>
      <div class="step"><span class="num">3</span><div><b>Share the post</b><p>Every ${R.sharesPerCanister} shares send an oxygen canister (+${R.canisterOxygen}%). The colony loses ${M.dailyDrop}% oxygen a day.</p></div></div>
    </div>
    <a class="btn wide yellow" href="${igUrl(M.handle)}" target="_blank" rel="noopener">OPEN @${esc(M.handle).toUpperCase()} ON INSTAGRAM</a>

    <h3>How the colony gets built</h3>
    <div class="build">
      <div class="build-row">
        <div class="flow"><span>1 follow</span><i>→</i><span>1 panel</span><i>→</i><span>${per} panels = 1 module</span></div>
        ${bar(M.nextProgress, per)}
        <small>Module ${M.modules + 1}: ${M.nextProgress} of ${per} panels up. ${per - M.nextProgress} more follows to finish it.</small>
      </div>
      <div class="build-row">
        <div class="flow"><span>1 comment</span><i>→</i><span>1 colonist</span><i>→</i><span>1 bunk</span></div>
        ${bar(inBunks, bunks, 'var(--green)')}
        <small>${inBunks} of ${bunks} bunks taken.${M.campCount ? ` ${M.campCount} waiting in Crater Camp for the next module.` : ''}</small>
      </div>
      <div class="build-row">
        <div class="flow"><span>${R.sharesPerCanister} shares</span><i>→</i><span>1 canister</span><i>→</i><span>+${R.canisterOxygen}% oxygen</span></div>
        ${bar(M.oxygen, 100, o2col)}
        <small>Oxygen is at ${Math.round(M.oxygen)}%. About ${daysLeft} days of air left.</small>
      </div>
      <div class="build-row">
        <div class="flow"><span>Everyone's points</span><i>→</i><span>The Beacon</span></div>
        ${bar(M.beacon, M.beaconMax, 'var(--o2)')}
        <small>${M.beacon} of ${M.beaconMax} segments. Next segment: ${M.beaconNext} of ${R.beaconPointsPerSegment} points. Finish it to call Earth and win the season.</small>
      </div>
    </div>

    <h3>Who moved in</h3>
    <div class="arrivals">${arrivalsHtml()}</div>

    <h3>How we track it</h3>
    <div class="note">Once a day we read the <b>public comments</b> on our latest post, and the <b>follower</b> and <b>share counts</b> Instagram shows us. Instagram doesn't say <i>who</i> followed, only how many, so follows build the colony together, and your comment is what gets you a bunk and points. Nothing is bought or faked.</div>

    <h3>Where you can live</h3>
    <ul class="rules">
      <li><b>Dorm.</b> Everyone starts with a bunk.</li>
      <li><b>Crater Camp.</b> If every bunk is taken, you wait outside until the next module is built.</li>
      <li><b>Pods.</b> Open at ${R.podsUnlockAt} colonists. This week's top ${R.pods} get a private pod.</li>
      <li><b>Apartments.</b> Open on day ${R.apartmentsUnlockDay}. The all-time top ${R.apartments} live here.</li>
    </ul>
    <h3>Points</h3>
    <table class="pts-table">${POINTS.map(([p, t]) => `<tr><td>${p}</td><td>${t}</td></tr>`).join('')}</table>
    <p class="hint">The most-liked comment of the day also decides tomorrow's choice.</p>
    <h3>Levels</h3>
    <div class="levels">${LEVELS.map(([n, p]) => `<span>${n}<b>${p}</b></span>`).join('')}</div>
    <h3>House rules</h3>
    <ul class="rules">
      <li>Every number is real and comes from Instagram.</li>
      <li>Points, votes and homes are never for sale. Anything paid has a SPONSOR sign.</li>
      <li>Handles are checked before they appear. No hate, no ads, nothing about kids. Ask and we take you out.</li>
      <li>This colony is made with AI.</li>
    </ul>`;
}

function renderTab() {
  const body = $('#tab-body');
  const fn = { join: tabJoin, bunk: tabBunk, ranking: tabRanking, council: tabCouncil, data: tabData }[state.tab] || tabJoin;
  body.innerHTML = fn();
  body.scrollTop = 0;
}

$('#tab-body').addEventListener('click', (e) => {
  const cp = e.target.closest('[data-copy]');
  if (cp) {
    navigator.clipboard?.writeText(cp.dataset.copy).then(() => { cp.textContent = 'COPIED'; setTimeout(() => { cp.textContent = 'COPY'; }, 1500); }).catch(() => {});
    return;
  }
  const row = e.target.closest('[data-h]');
  if (row) { const c = M.cols.find((cc) => cc.handle === row.dataset.h); if (c) select(c); return; }
  const mod = e.target.closest('[data-mod]');
  if (mod) { search(mod.dataset.mod); return; }
  const rk = e.target.closest('[data-rank]');
  if (rk) { state.rankMode = rk.dataset.rank; renderTab(); }
});
$('#tab-body').addEventListener('change', (e) => { if (e.target.id === 'rank-filter') { state.rankFilter = e.target.value; renderTab(); } });
$('#tab-body').addEventListener('submit', (e) => { e.preventDefault(); search($('#q').value); });
document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => { setTab(b.dataset.tab); openSheet(true); }));
$('#sheet-toggle').addEventListener('click', () => openSheet($('#panel').classList.contains('collapsed')));
$('#btn-all').addEventListener('click', fitAll);
$('#btn-beacon').addEventListener('click', () => { const s = world.spots().beacon; flyTo(s.x, s.y, Math.max(cam.z, 3)); });
$('#btn-dorm').addEventListener('click', focusDorm);
$('#btn-how').addEventListener('click', () => { setTab('join'); openSheet(true); });
$('#join-cta').addEventListener('click', () => { setTab('join'); openSheet(true); });

// ---- HUD -------------------------------------------------------------------
function renderHud() {
  $('#brand').textContent = M.name.toUpperCase();
  $('#day').textContent = `● DAY ${M.day}`;
  $('#s-mod').textContent = M.modules;
  $('#s-col').textContent = M.residents.length;
  const o2 = $('#s-o2');
  o2.textContent = `${Math.round(M.oxygen)}%`;
  o2.style.color = M.oxygen > 50 ? 'var(--o2)' : M.oxygen > 25 ? 'var(--warn)' : 'var(--red)';
  $('#s-beacon').textContent = `${M.beacon}/${M.beaconMax}`;
  document.title = `${M.name} · find your bunk`;
  $('#demo-banner').hidden = !DEMO;
  const st = $('#status-banner');
  if (M.oxygen <= 0) { st.hidden = false; st.textContent = 'OXYGEN GONE · SEASON OVER'; st.className = 'banner bad'; }
  else if (M.beacon >= M.beaconMax) { st.hidden = false; st.textContent = 'SIGNAL REACHED EARTH · SEASON WON'; st.className = 'banner good'; }
  else if (M.oxygen <= 25) { st.hidden = false; st.textContent = 'LOW OXYGEN · SHARE TO SEND CANISTERS'; st.className = 'banner bad'; }
  else st.hidden = true;
}

// ---- boot ------------------------------------------------------------------
async function boot() {
  try {
    const d = await loadData();
    M = buildModel(d);
  } catch (err) {
    $('#tab-body').innerHTML = `<p class="hint warn">Couldn't load the colony. Try again in a minute.</p>`;
    console.error(err);
    return;
  }
  world.build(M);
  renderHud();
  setTab('join');
  resize();
  cam.z = 3; focusDorm(); anim.ms = 1;
  window.addEventListener('resize', resize);
  new ResizeObserver(resize).observe(cv);
  // ?h=handle, or the handle this visitor found last time
  let saved = null;
  try { saved = localStorage.getItem(DEMO ? 'mc_handle_demo' : 'mc_handle'); } catch {}
  const h = new URLSearchParams(location.search).get('h') || saved;
  if (h) setTimeout(() => search(h), 300);
  if (document.fonts?.load) { document.fonts.load('600 12px "Space Grotesk"'); document.fonts.load('700 12px "Space Grotesk"'); }
  requestAnimationFrame(loop);
}

boot();
