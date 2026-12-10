// Reel cover, 1080x1920.
import { World, L, mulberry } from '../js/world.js';
import { buildModel } from '../js/model.js';

Math.random = mulberry(11);
const OW = 1080, OH = 1920;
const YEL = '#ffd23d', CYAN = '#4de1ff', INK = '#05060f', PAPER = '#f4efe0';
const PIX = (w, s) => `400 ${Math.round(s * 1.2)}px "Jersey 15"`;
const SANS = (w, s) => `${w} ${s}px "Space Grotesk"`;

const cv = document.getElementById('thumb');
const ctx = cv.getContext('2d');
const world = new World({ skyPad: 1500, groundPad: 400 });

function px(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
function dashed(c, x, y, w, h, col) {
  c.fillStyle = col;
  for (let i = 0; i < w; i++) if (i % 4 < 2) { c.fillRect(x + i, y, 1, 1); c.fillRect(x + i, y + h - 1, 1, 1); }
  for (let i = 0; i < h; i++) if (i % 4 < 2) { c.fillRect(x, y + i, 1, 1); c.fillRect(x + w - 1, y + i, 1, 1); }
}

function ghost(c, x, y, a = 0.6) {
  c.globalAlpha = a;
  px(c, x + 1, y - 9, 3, 3, '#ffffff'); px(c, x, y - 6, 5, 4, '#ffffff');
  px(c, x + 1, y - 2, 1, 2, '#ffffff'); px(c, x + 3, y - 2, 1, 2, '#ffffff');
  c.globalAlpha = 1;
}

// Draw a region of the world, scaled crisp, into a destination rectangle.
function crop(wx, wy, ww, wh, dx, dy, dw, dh) {
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(world.buf, wx, wy, ww, wh, dx, dy, dw, dh);
}

function shadowText(text, x, y, font, col, sh = 6, stroke = 0) {
  ctx.font = font;
  ctx.fillStyle = INK; ctx.fillText(text, x + sh, y + sh);
  if (stroke) { ctx.lineWidth = stroke; ctx.strokeStyle = INK; ctx.lineJoin = 'miter'; ctx.strokeText(text, x, y); }
  ctx.fillStyle = col; ctx.fillText(text, x, y);
}

function chip(lines, x, y, o = {}) {
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const fonts = [PIX(700, o.s1 || 34), SANS(600, o.s2 || 24)];
  const widths = lines.map((l, i) => { ctx.font = fonts[i]; return ctx.measureText(l).width; });
  const w = Math.max(...widths) + 36, h = lines.length === 2 ? 84 : 52;
  const lx = x - w / 2, ly = y - h / 2;
  ctx.fillStyle = '#000'; ctx.fillRect(lx + 6, ly + 6, w, h);
  ctx.fillStyle = 'rgba(11,14,31,0.95)'; ctx.fillRect(lx, ly, w, h);
  ctx.strokeStyle = o.border || '#e6ebf3'; ctx.lineWidth = 3; ctx.strokeRect(lx + 1.5, ly + 1.5, w - 3, h - 3);
  ctx.font = fonts[0]; ctx.fillStyle = o.c1 || '#ffffff'; ctx.fillText(lines[0], x, lines.length === 2 ? y - 16 : y + 1);
  if (lines[1]) { ctx.font = fonts[1]; ctx.fillStyle = o.c2 || '#a3abd3'; ctx.fillText(lines[1], x, y + 22); }
  ctx.restore();
}

function card(img, caption, cx, cy, rot, o = {}) {
  const w = 300, h = 360, pad = 16, capH = 62;
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(rot * Math.PI / 180);
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(-w / 2 + 12, -h / 2 + 14, w, h);
  ctx.fillStyle = PAPER; ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.save();
  ctx.beginPath(); ctx.rect(-w / 2 + pad, -h / 2 + pad, w - pad * 2, h - pad * 2 - capH); ctx.clip();
  img(-w / 2 + pad, -h / 2 + pad, w - pad * 2, h - pad * 2 - capH);
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.strokeRect(-w / 2 + pad, -h / 2 + pad, w - pad * 2, h - pad * 2 - capH);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = PIX(700, 36); ctx.fillStyle = o.capCol || INK;
  ctx.fillText(caption, 0, h / 2 - capH / 2 - 8);
  ctx.restore();
}

async function render() {
  await Promise.all([document.fonts.load(PIX(700, 100)), document.fonts.load(SANS(600, 30))]);
  await document.fonts.ready;
  const DATA = await (await fetch('/data/colony.json')).json();
  const m = buildModel(DATA);
  world.build(m);
  world.frame(1000, 16);
  const f = world.actors.find((a) => a.c.founder);
  const camp = world.actors.filter((a) => a.kind === 'camp');
  const pick = camp.find((a) => /chef/i.test(a.c.role)) || camp[0];
  const dorm = world.actors.find((a) => a.kind === 'dorm' && !a.c.founder);

  // ---- background: the colony with its crowded camp
  const z = 3.3;
  const camX = 330, camY = world.G - (1215 - OH / 2) / z;
  const vw = OW / z, vh = OH / z;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(world.buf, camX - vw / 2, camY - vh / 2, vw, vh, 0, 0, OW, OH);
  const S = (wx, wy) => ({ x: (wx - (camX - vw / 2)) * z, y: (wy - (camY - vh / 2)) * z });

  const e = world.earth;
  ctx.drawImage(world.buf, e.x - e.r - 3, e.y - e.r - 3, e.r * 2 + 6, e.r * 2 + 6, 870, 60, 150, 150);
  let g = ctx.createLinearGradient(0, 0, 0, 760);
  g.addColorStop(0, 'rgba(4,5,13,0.75)'); g.addColorStop(1, 'rgba(4,5,13,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, OW, 760);
  g = ctx.createRadialGradient(OW / 2, OH * 0.55, OH * 0.3, OW / 2, OH * 0.55, OH * 0.8);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, OW, OH);

  // chips on the scene
  const campP = S(L.CAMP_X + 10, world.G - 36);
  chip([`CRATER CAMP`, `${camp.length} sleeping outside`], campP.x + 30, campP.y - 70, { c1: '#ffcf3d', border: '#ffcf3d', s1: 30 });
  const nt = world.dormTop - 4 - L.MOD_H;
  const np = S(L.DORM_X + 125, nt + L.MOD_H / 2);
  chip(['NEXT ROOM', `${DATA.stats.followers} / 20 follows`], np.x, np.y - 6, { c1: YEL, border: YEL, s1: 30 });

  // ---- title block
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  shadowText(`DAY ${DATA.day}`, OW / 2, 400, PIX(700, 220), YEL, 12, 16);
  shadowText(`${m.residents.length} MOVED IN.`, OW / 2, 500, PIX(700, 74), '#ffffff', 6, 8);
  shadowText(`${m.R.bunksPerModule} BUNKS.`, OW / 2, 585, PIX(700, 74), YEL, 6, 8);
  ctx.font = SANS(700, 28);
  const strip = `${m.residents.length + 1} COLONISTS  ·  BEACON ${m.beacon}/${m.beaconMax}  ·  O2 ${m.oxygen}%`;
  const sw = ctx.measureText(strip).width + 40;
  ctx.fillStyle = 'rgba(11,14,31,0.92)'; ctx.fillRect(OW / 2 - sw / 2, 625, sw, 50);
  ctx.fillStyle = CYAN; ctx.textBaseline = 'middle'; ctx.fillText(strip, OW / 2, 651);

  // ---- three cards: a resident, the camp, home
  const face = (a, cw) => (x, y, w, h) => {
    ctx.fillStyle = '#1d2240'; ctx.fillRect(x, y, w, h);
    const ch = cw * h / w;
    crop(a.x + 2.5 - cw / 2, a.y - ch + 7, cw, ch, x, y, w, h);
  };
  const campImg = (x, y, w, h) => {
    ctx.fillStyle = '#1d2240'; ctx.fillRect(x, y, w, h);
    const cw = 56, ch = cw * h / w;
    crop(L.CAMP_X + 22 - cw / 2, world.G - ch + 6, cw, ch, x, y, w, h);
  };
  const earthImg = (x, y, w, h) => {
    ctx.fillStyle = '#04050d'; ctx.fillRect(x, y, w, h);
    const cw = 64, ch = cw * h / w;
    crop(e.x - cw / 2, e.y - ch / 2 + 4, cw, ch, x, y, w, h);
  };
  card(face(dorm || f, 26), (dorm ? DATA.colonists[(dorm.c.idx)].name : 'ME').toUpperCase(), 205, 1470, -5);
  card(campImg, 'THE CAMP', 540, 1455, 0, { capCol: '#b8741a' });
  card(earthImg, 'HOME', 875, 1470, 5);
  window.thumbDone = true;
}

window.thumbReady = render();
