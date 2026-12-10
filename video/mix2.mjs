// Audio for reel #2: voice lines at fixed starts, sound effects on every beat (same timeline as the picture), music ducked under the voice.
//   node mix2.mjs        -> audio/day2/final.m4a   (voice lines are optional: audio/day2/vo/L1.mp3 ...)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { T, plan } from './timeline2.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const A = path.join(HERE, 'audio', 'day2');
const D = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'data', 'colony.json'), 'utf8'));
const P = plan(D);

// when each voice line starts (the lines themselves are in SCRIPT.md, "Reel 2")
const t20 = P.t20 ?? 15.2;
const VO = { L1: 0.45, L2: 2.65, L3: 4.7, L4: 7.05, L5: 8.9, L6: 11.0, L7: 12.8, L8: t20 + 0.1, L9: T.fight + 0.1, L10: T.dig + 0.1, L11: T.bike + 0.1, L12: T.rocket - 0.25, L13: T.card + 0.3 };

const cues = []; // [file, time, volume]
const add = (f, t, v = 1) => cues.push([f, t, v]);
add('whoosh', T.flip1 - 0.12, 0.9); add('whoosh', T.flip2 - 0.12, 0.9);
for (const k of ['fight', 'dig', 'bike', 'rocket']) add('whoosh', T[k] - 0.3, 0.7);
add('whoosh', T.card - 0.1, 0.8);
add('ding', 0.38, 0.8); add('ding', 2.68, 0.8);
add('pop', 4.9, 0.7); add('pop', 7.1, 0.7); add('pop', 8.9, 0.7);
P.arrivals.forEach((t) => add('pop', t, 0.5));
P.followTimes.forEach((t, i) => { if (i % 3 === 0) add('ding', t, 0.35); });
add('thunk', t20, 1); add('ding', t20 + 0.05, 0.8);
add('flame', T.fight + 0.85, 0.9);                       // the alien hunter fires
add('thunk', T.dig + 0.25, 0.6); add('thunk', T.dig + 0.65, 0.6); add('sparkle', T.dig + 1.25, 0.9); // dig, dig, gem
add('whoosh', T.bike + 0.35, 0.5);                       // the bikes zoom past
add('flame', T.rocket + 0.2, 0.7);                       // lift-off
add('boom', T.rocket + 1.5, 1);                         // the rocket explodes
add('pop', T.rocket + 2.7, 0.5);
add('sparkle', T.card + 0.15, 0.9);

const inputs = [];
const filters = [];
const labels = [];
let n = 0;
const input = (f) => { inputs.push('-i', f); return n++; };
const LEN = T.end;

// music
const mi = input(path.join(A, 'music.mp3'));
filters.push(`[${mi}:a]aresample=48000,volume=0.5,afade=t=in:d=0.5,afade=t=out:st=${LEN - 2.2}:d=2.2,atrim=0:${LEN},apad=whole_dur=${LEN}[mus]`);

// voice
const voLabels = [];
for (const [k, t] of Object.entries(VO)) {
  const f = path.join(A, 'vo3', `${k}.mp3`);
  if (!fs.existsSync(f)) continue;
  const i = input(f);
  const ms = Math.round(t * 1000);
  filters.push(`[${i}:a]aresample=48000,highpass=f=70,acompressor=threshold=-20dB:ratio=3:attack=5:release=120,adelay=${ms}|${ms},apad=whole_dur=${LEN},atrim=0:${LEN}[v${i}]`);
  voLabels.push(`[v${i}]`);
}

// sound effects
const sfxIdx = {};
const sfxLabels = [];
cues.forEach(([f, t, v], j) => {
  if (!(f in sfxIdx)) sfxIdx[f] = input(path.join(A, 'sfx', `${f}.mp3`));
  const i = sfxIdx[f];
  const ms = Math.round(t * 1000);
  filters.push(`[${i}:a]asplit=1[s${j}x];[s${j}x]aresample=48000,volume=${(0.55 * v).toFixed(2)},adelay=${ms}|${ms},apad=whole_dur=${LEN},atrim=0:${LEN}[s${j}]`);
  sfxLabels.push(`[s${j}]`);
});
// ffmpeg can't reuse one input label twice, so split each sfx input per use
const used = {};
let g = filters.join(';');
for (const f of Object.keys(sfxIdx)) {
  const count = cues.filter((c) => c[0] === f).length;
  const outs = Array.from({ length: count }, (_, k) => `[${f}_${k}]`).join('');
  g = `[${sfxIdx[f]}:a]asplit=${count}${outs};` + g;
}
let k2 = {};
g = g.replace(/\[(\d+):a\]asplit=1\[s(\d+)x\];\[s\2x\]/g, (m, idx, j) => {
  const f = cues[Number(j)][0];
  k2[f] = (k2[f] ?? -1) + 1;
  return `[${f}_${k2[f]}]`;
});
// remove the placeholder splitting we replaced: sfx inputs are now only referenced via the asplit labels
const vo = voLabels.length ? voLabels.join('') + `amix=inputs=${voLabels.length}:normalize=0:duration=longest,apad=whole_dur=${LEN},atrim=0:${LEN}[vo]` : `anullsrc=r=48000:cl=stereo,atrim=0:${LEN}[vo]`;
g += ';' + vo;
g += `;${sfxLabels.join('')}amix=inputs=${sfxLabels.length}:normalize=0:duration=longest,atrim=0:${LEN}[sfx]`;
g += `;[vo]asplit=2[vo1][key];[mus][key]sidechaincompress=threshold=0.025:ratio=7:attack=15:release=450[duck]`;
g += `;[vo1][duck][sfx]amix=inputs=3:normalize=0:duration=longest,loudnorm=I=-14:TP=-1.5:LRA=11[out]`;

fs.writeFileSync(path.join(A, 'graph.txt'), g);
const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex_script', path.join(A, 'graph.txt'), '-map', '[out]', '-t', String(LEN), '-ar', '48000', '-c:a', 'aac', '-b:a', '256k', path.join(A, 'final.m4a')], { stdio: 'inherit' });
console.log(r.status === 0 ? 'wrote audio/day2/final.m4a' : 'ffmpeg failed');
