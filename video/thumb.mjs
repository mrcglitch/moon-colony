// Renders thumb.html to out/cover_9x16.png.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
await page.route('http://film.local/**', (route) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(route.request().url()).pathname));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) return route.fulfill({ status: 404, body: '' });
  route.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || 'application/octet-stream' });
});
page.on('pageerror', (e) => console.error('[page error]', e.message));
await page.goto(`http://film.local/video/${process.env.THUMB || 'thumb'}.html`);
await page.evaluate(() => window.thumbReady);
const url = await page.evaluate(() => document.getElementById('thumb').toDataURL('image/png'));
fs.mkdirSync(path.join(HERE, 'out'), { recursive: true });
const full = path.join(HERE, 'out', process.env.OUT || 'cover_9x16.png');
fs.writeFileSync(full, Buffer.from(url.split(',')[1], 'base64'));
console.log('wrote out/cover_9x16.png');
await browser.close();
