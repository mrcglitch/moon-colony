// Audio for reel #3 (meteor shower): voice at fixed starts, sound effects on the beats, music ducked under the voice.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { T } from './timeline3.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const A = path.join(HERE, 'audio', 'day3');
const VO = { L1: 0.3, L2: 2.6, L3: 5.7, L4: 9.45, L5: 14.65, L6: 18.35, L7: 22.15, L8: 24.35, L9: 27.0 };

const cues = [];
const add = (f, t, v = 1) => cues.push([f, t, v]);
add('flame', 0.15, 0.8);
[0.55, 1.25, 1.95, 2.75, 3.55, 4.35].forEach((t) => add('boom', t, 0.8));
add('whoosh', T.flip - 0.12, 0.9);
add('alarm', 5.9, 0.6); add('alarm', T.mir + 0.1, 0.6);
add('pop', 5.8, 0.6); add('pop', T.mir + 0.1, 0.6); add('pop', T.aiman + 0.1, 0.6);
add('whoosh', T.mir - 0.3, 0.6); add('whoosh', T.aiman - 0.3, 0.6); add('whoosh', T.charge0 - 0.3, 0.6);
add('charge', T.charge0, 0.9);
add('ding', 19.0, 0.5); add('ding', 20.2, 0.5); add('ding', 21.0, 0.5);
add('thunk', T.nope, 1);
[24.6, 25.1, 25.7, 26.3].forEach((t) => add('boom', t, 0.8));
add('whoosh', T.card - 0.1, 0.8); add('sparkle', T.card + 0.15, 0.9);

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
  const f = path.join(A, 'vo', `${k}.mp3`);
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
console.log(r.status === 0 ? 'wrote audio/day3/final.m4a' : 'ffmpeg failed');
