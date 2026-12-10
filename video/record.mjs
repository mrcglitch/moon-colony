// Renders film.html frame by frame in headless Chrome and encodes it with ffmpeg.
//   node record.mjs                     -> out/moon-colony-reel.mp4
//   STILLS=1,5,14,20 node record.mjs    -> frames/still_XXs.png only (quick checks)
//   AUDIO=vo.wav node record.mjs        -> same video with the VO mixed in
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const FPS = 60;
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.mjs': 'text/javascript', '.png': 'image/png' };

const stills = (process.env.STILLS || '').split(',').filter(Boolean).map(Number);
const out = process.env.OUT || path.join(HERE, 'out', 'moon-colony-reel.mp4');

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--force-device-scale-factor=1'] });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
await page.route('http://film.local/**', (route) => {
  const u = new URL(route.request().url());
  const f = path.join(ROOT, decodeURIComponent(u.pathname));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) return route.fulfill({ status: 404, body: 'not found' });
  route.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || 'application/octet-stream' });
});
page.on('pageerror', (e) => console.error('[page error]', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.error('[page]', m.text()); });

await page.goto(`http://film.local/video/${process.env.FILM || 'film'}.html`);
const total = await page.evaluate(async () => { await window.filmReady; return window.filmFrames; });
console.log(`film: ${total} frames at ${FPS}fps (${(total / FPS).toFixed(1)}s)`);

const t0 = Date.now();
if (stills.length) {
  const want = new Map(stills.map((s) => [Math.round(s * FPS), s]));
  const last = Math.max(...want.keys());
  fs.mkdirSync(path.join(HERE, 'frames'), { recursive: true });
  for (let i = 0; i <= last; i++) {
    if (want.has(i)) {
      const url = await page.evaluate((n) => window.renderFrame(n), i);
      const file = path.join(HERE, 'frames', `still_${String(Math.round(want.get(i) * 100)).padStart(5, '0')}.png`);
      fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
      console.log('saved', file);
    } else {
      await page.evaluate((n) => window.stepFrame(n), i);
    }
  }
} else {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const args = ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-'];
  if (process.env.AUDIO) args.push('-i', process.env.AUDIO, '-c:a', 'aac', '-b:a', '256k', '-shortest');
  args.push('-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-tune', 'animation', '-pix_fmt', 'yuv420p',
    '-profile:v', 'high', '-level', '4.2', '-r', String(FPS), '-movflags', '+faststart', out);
  const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0; i < total; i++) {
    const url = await page.evaluate((n) => window.renderFrame(n), i);
    const buf = Buffer.from(url.split(',')[1], 'base64');
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if (i % 300 === 0) console.log(`frame ${i}/${total}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  console.log('wrote', out);
}
console.log(`done in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
await browser.close();
