// Anny 몸을 정면 그림으로 뽑기 (외부 라이브러리 없이 삼각형을 직접 칠한다)
// node silhouette.mjs <성별 0|1> <키cm> <몸무게kg> <출력 이름>
// → 이름-shade.png (회색 음영, AI에 넘길 기준), 이름-mask.png (초록 윤곽, 일치율 재기용)
//   이름-parts.png (팔은 빨강, 나머지 몸은 초록, 겹치면 노랑: 팔에 가려진 몸통 가장자리도 남는다)
import { readFileSync } from 'node:fs';
import { writePng } from '../png.mjs';

const [g, cm, kg, out] = [Number(process.argv[2]), Number(process.argv[3]), Number(process.argv[4]), process.argv[5]];
const meta = JSON.parse(readFileSync('body.json'));
const raw = readFileSync('body.bin'), BODY = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
const fr = readFileSync('faces.bin'), FACES = new Uint16Array(fr.buffer, fr.byteOffset, fr.length / 2);
const NV = meta.nv, S = NV * 3;
const REG = readFileSync('regions.bin'); // 정점당 7개: 머리 손 발 몸통 팔 다리 목
const armOf = (v) => REG[v * 7 + 1] + REG[v * 7 + 4];

// 브라우저 화면(index.html)과 같은 계산
const bil = (tab, H, W, h, w) => { const fh = Math.min(H.length - 1.001, Math.max(0, h / (H[1] - H[0]))), fw = Math.min(W.length - 1.001, Math.max(0, (w - W[0]) / (W[1] - W[0]))); const i = Math.floor(fh), j = Math.floor(fw), a = fh - i, b = fw - j; return tab[i][j] * (1 - a) * (1 - b) + tab[i + 1][j] * a * (1 - b) + tab[i][j + 1] * (1 - a) * b + tab[i + 1][j + 1] * a * b; };
const t = meta.table[g], t2 = meta.table2[g]; let best = [1e9, 0.4, 0.5, 0];
for (let h = 0; h <= 1; h += 0.004) {
  for (let w = -0.3; w <= meta.wmax; w += 0.01) { const e = (bil(t.cm, meta.tableH, meta.tableW, h, w) - cm) ** 2 + ((bil(t.kg, meta.tableH, meta.tableW, h, w) - kg) / 1.5) ** 2; if (e < best[0]) best = [e, h, w, 0]; }
  for (let x = 0; x <= 2; x += 0.02) { const e = (bil(t2.cm, meta.tableH, meta.tableE, h, x) - cm) ** 2 + ((bil(t2.kg, meta.tableH, meta.tableE, h, x) - kg) / 1.5) ** 2; if (e < best[0]) best = [e, h, meta.wmax, x]; }
}
const [, H, Wt, EX] = best;
const wCoef = (w) => w <= 0.5 ? [1 - w / 0.5, w / 0.5, 0] : [0, 1 - (w - 0.5) / 0.5, (w - 0.5) / 0.5];
const pos = new Float32Array(S), cg = [1 - g, g], cw = wCoef(Wt), ch = [1 - H, H];
for (let gi = 0; gi < 2; gi++) for (let wi = 0; wi < 3; wi++) for (let hi = 0; hi < 2; hi++) { const c = cg[gi] * cw[wi] * ch[hi]; if (!c) continue; const o = ((gi * 3 + wi) * 2 + hi) * S; for (let i = 0; i < S; i++) pos[i] += c * BODY[o + i]; }
const ex = meta.extra[g];
meta.locals.forEach((name, li) => { const v = (ex[name] || 0) * EX; if (!v) return; const o = (12 + g * meta.locals.length + li) * S; for (let i = 0; i < S; i++) pos[i] += v * BODY[o + i]; });

// 정면 직교 투영: 1344px = 2.0m, 발바닥은 y=1290
const Wd = 768, Hd = 1344, PX = Hd / 2.0;
let minZ = Infinity; for (let i = 2; i < S; i += 3) minZ = Math.min(minZ, pos[i]);
const P = (v) => [Wd / 2 + pos[v * 3] * PX, 1290 - (pos[v * 3 + 2] - minZ) * PX, -pos[v * 3 + 1]]; // x, y, 깊이(앞이 큼)
const parts = new Uint8ClampedArray(Wd * Hd * 4), zbuf = new Float32Array(Wd * Hd).fill(-Infinity), shade = new Uint8ClampedArray(Wd * Hd * 4), mask = new Uint8ClampedArray(Wd * Hd * 4);
for (let i = 0; i < Wd * Hd; i++) { shade.set([255, 255, 255, 255], i * 4); mask.set([255, 255, 255, 255], i * 4); parts.set([0, 0, 0, 255], i * 4); }
const L = [-0.35, 0.45, 0.82]; // 빛: 왼쪽 위 앞
for (let f = 0; f < FACES.length; f += 3) {
  const [a, b, c] = [P(FACES[f]), P(FACES[f + 1]), P(FACES[f + 2])];
  const A = [pos[FACES[f] * 3], pos[FACES[f] * 3 + 1], pos[FACES[f] * 3 + 2]], B = [pos[FACES[f + 1] * 3], pos[FACES[f + 1] * 3 + 1], pos[FACES[f + 1] * 3 + 2]], C = [pos[FACES[f + 2] * 3], pos[FACES[f + 2] * 3 + 1], pos[FACES[f + 2] * 3 + 2]];
  const u = B.map((x, i) => x - A[i]), v = C.map((x, i) => x - A[i]);
  let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const nl = Math.hypot(...n) || 1; n = n.map((x) => x / nl);
  const nv = [n[0], n[2], -n[1]]; // 화면 좌표계 (x, 위, 앞)
  const lum = Math.round(70 + 165 * Math.max(0, Math.abs(nv[0] * L[0] + nv[1] * L[1] + nv[2] * L[2])));
  const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(Wd - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
  const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(Hd - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
  const isArm = armOf(FACES[f]) + armOf(FACES[f + 1]) + armOf(FACES[f + 2]) > 3 * 127;
  const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (!den) continue;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const w1 = ((b[1] - c[1]) * (x + 0.5 - c[0]) + (c[0] - b[0]) * (y + 0.5 - c[1])) / den, w2 = ((c[1] - a[1]) * (x + 0.5 - c[0]) + (a[0] - c[0]) * (y + 0.5 - c[1])) / den, w3 = 1 - w1 - w2;
    if (w1 < 0 || w2 < 0 || w3 < 0) continue;
    const z = w1 * a[2] + w2 * b[2] + w3 * c[2], i = y * Wd + x;
    parts[i * 4 + (isArm ? 0 : 1)] = 255;
    if (z <= zbuf[i]) continue; zbuf[i] = z;
    shade.set([lum, lum, lum, 255], i * 4); mask.set([0, 255, 0, 255], i * 4);
  }
}
writePng(`${out}-shade.png`, { width: Wd, height: Hd, data: shade });
writePng(`${out}-mask.png`, { width: Wd, height: Hd, data: mask });
writePng(`${out}-parts.png`, { width: Wd, height: Hd, data: parts });
console.log(`h=${H.toFixed(3)} w=${Wt.toFixed(2)} extra=${EX.toFixed(2)} → ${out}-shade.png`);
