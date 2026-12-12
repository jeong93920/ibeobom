// 생김새는 AI, 몸 모양은 코드
// 1) Anny로 키·몸무게에 맞는 초록 윤곽을 만들고  2) AI가 그 윤곽대로 매장 마네킹을 그린 뒤
// 3) 코드가 AI 그림을 윤곽에 정확히 맞춘다: 발바닥·정수리·가운데를 맞추고, 높이마다 좌우로 늘이거나 줄인다
// node ai-fit.mjs <이름> <성별 m|f> <키cm> <몸무게kg> [--no-gen 이미 그린 그림 재사용]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { gen } from '../gen.mjs';
import { readPng, writePng } from '../png.mjs';

const [name, sex, cm, kg] = process.argv.slice(2);
const DIR = 'fit'; mkdirSync(DIR, { recursive: true });
const base = `${DIR}/${name}`;
const STYLE = { m: 'sil-m170-90-ai-mask.png', f: '../v2-f-beige.png' };

if (!existsSync(`${base}-mask.png`)) execFileSync('node', ['silhouette.mjs', sex === 'm' ? '0' : '1', cm, kg, base]);
if (!existsSync(`${base}-raw.png`)) {
  await gen({
    images: [`${base}-mask.png`, STYLE[sex]], out: `${base}-raw.png`,
    prompt: `The first image is a flat green silhouette: the EXACT body outline of a ${cm} cm, ${kg} kg ${sex === 'm' ? 'man' : 'woman'}. Follow its left and right edges at every height: shoulders, arms, belly, waist, hips, thighs and calves must be exactly as wide as the silhouette. Keep everything as wide as the silhouette, including belly, hips, thighs and upper arms: do not slim or idealize anything. These are average Korean (East Asian) adult proportions: the head is as large as the silhouette's head (about 1/7.3 of the height, larger than a typical Western mannequin head) and the legs are as long as in the silhouette, not longer. Keep the top of the head and the soles of the feet on the same rows, and keep the body centered where it is. Completely repaint the silhouette: nothing green may remain.
The second image shows the visual style only (ignore its body shape).
Render a photorealistic product photo of a retail display ${sex === 'm' ? 'male' : 'female'} mannequin with exactly that body: smooth seamless matte light-beige fiberglass, featureless egg-shaped head with no face, no ears, no hair, ${sex === 'm' ? 'no nipples' : 'smooth molded chest with no nipples'}, relaxed hands with fingers together, both feet flat on the floor, arms hanging like the silhouette. Soft even studio lighting, plain light-gray background, soft floor shadow. No clothes, no stand, no text.`,
  });
}

const isFig = (d, i) => d[i] - d[i + 2] > 14 && !(d[i] > 245 && d[i + 1] > 245 && d[i + 2] > 245); // 살구색 마네킹
const isMask = (d, i) => d[i] === 0 && d[i + 1] === 255;
const mask = readPng(`${base}-mask.png`), raw = readPng(`${base}-raw.png`);
const W = mask.width, H = mask.height;

function box(img, test) {
  let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) if (test(img.data, (y * img.width + x) * 4)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { x0, x1, y0, y1 };
}
function sample(img, sx, sy, out, o) {
  sx = Math.max(0, Math.min(img.width - 1.001, sx)); sy = Math.max(0, Math.min(img.height - 1.001, sy));
  const ix = Math.floor(sx), iy = Math.floor(sy), fx = sx - ix, fy = sy - iy, d = img.data, w = img.width;
  for (let c = 0; c < 3; c++) out[o + c] = d[(iy * w + ix) * 4 + c] * (1 - fx) * (1 - fy) + d[(iy * w + ix + 1) * 4 + c] * fx * (1 - fy) + d[((iy + 1) * w + ix) * 4 + c] * (1 - fx) * fy + d[((iy + 1) * w + ix + 1) * 4 + c] * fx * fy;
  out[o + 3] = 255;
}
function iou(img) {
  let I = 0, U = 0;
  for (let i = 0; i < W * H * 4; i += 4) { const a = isMask(mask.data, i), b = isFig(img.data, i); if (a && b) I++; if (a || b) U++; }
  return I / U;
}

// 1단계: 발바닥·정수리·가운데 맞추기 (크기는 위아래 길이로)
const A = box(raw, isFig), M = box(mask, isMask);
const s = (M.y1 - M.y0) / (A.y1 - A.y0), cxA = (A.x0 + A.x1) / 2, cxM = (M.x0 + M.x1) / 2;
const al = { width: W, height: H, data: new Uint8ClampedArray(W * H * 4) };
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) sample(raw, cxA + (x - cxM) / s, A.y1 + (y - M.y1) / s, al.data, (y * W + x) * 4);

// 2단계: 높이마다 좌우 맞추기. 한 줄에서 몸이 있는 구간(팔|몸통|팔, 다리|다리)을 찾아
// AI 구간 경계를 윤곽 구간 경계로 옮기는 지도를 만들고, 위아래로 부드럽게 이은 뒤 다시 그린다
const runs = (img, test, y) => {
  const r = []; let st = -1;
  for (let x = 0; x <= W; x++) { const on = x < W && test(img.data, (y * W + x) * 4); if (on && st < 0) st = x; if (!on && st >= 0) { if (x - st >= 3) r.push([st, x]); st = -1; } }
  return r;
};
// 머리: 윤곽은 귀가 튀어나온 사람 머리라 줄마다 맞추면 울퉁불퉁해진다.
// 이마 높이(머리의 20%)에서 폭 비율을 하나 구해 머리 전체를 그 비율로 가로로 키운다 (모양은 AI 그대로)
const headLen = (M.y1 - M.y0) / 7.25, headEnd = M.y0 + headLen; // 두신지수 7.25
const outerOf = (img, f, y) => { const r = runs(img, f, y); return r.length ? [r[0][0], r[r.length - 1][1]] : null; };
let headScale = 1;
{
  const y = Math.round(M.y0 + headLen * 0.2), m0 = outerOf(mask, isMask, y), a0 = outerOf(al, isFig, y);
  if (m0 && a0) headScale = Math.min(1.6, Math.max(0.8, (m0[1] - m0[0]) / (a0[1] - a0[0])));
  console.log(`머리 폭 ${headScale.toFixed(2)}배`);
}
const srcX = new Float32Array(W * H), good = new Uint8Array(H), body = new Uint8Array(H);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) srcX[y * W + x] = x;
  const ra = runs(al, isFig, y); let rm = runs(mask, isMask, y);
  if (!ra.length || !rm.length) continue;
  body[y] = 1;
  if (y <= headEnd) { // 머리 줄은 바깥 폭만 맞춘다
    const a0 = [ra[0][0], ra[ra.length - 1][1]], c = (a0[0] + a0[1]) / 2, hw = (a0[1] - a0[0]) / 2 * headScale;
    rm = [[c - hw, c + hw]]; ra.splice(0, ra.length, a0);
  }
  if (ra.length !== rm.length) continue; // 구간 짝이 안 맞는 줄은 아래에서 위아래 줄로 채운다
  const kOut = [0, ...rm.flat(), W - 1], kSrc = [0, ...ra.flat(), W - 1];
  let bad = false;
  for (let k = 1; k < kOut.length - 2; k++) { const r = (kOut[k + 1] - kOut[k] + 1) / (kSrc[k + 1] - kSrc[k] + 1); if (r < 0.4 || r > 2.5) bad = true; }
  if (bad) continue;
  good[y] = 1; let k = 0;
  for (let x = 0; x < W; x++) {
    while (k < kOut.length - 2 && x > kOut[k + 1]) k++;
    const t = (x - kOut[k]) / Math.max(1, kOut[k + 1] - kOut[k]);
    srcX[y * W + x] = kSrc[k] + t * (kSrc[k + 1] - kSrc[k]);
  }
}
// 짝이 안 맞은 줄: 가장 가까운 위·아래의 잘 맞은 줄 지도를 거리에 따라 섞는다
let nGood = 0, nFill = 0;
for (let y = 0; y < H; y++) {
  if (good[y]) { nGood++; continue; } if (!body[y]) continue;
  let a = y, b = y; while (a >= 0 && !good[a]) a--; while (b < H && !good[b]) b++;
  if (a < 0 && b >= H) continue; nFill++;
  const t = a < 0 ? 1 : b >= H ? 0 : (y - a) / (b - a);
  for (let x = 0; x < W; x++) srcX[y * W + x] = (a < 0 ? 0 : srcX[a * W + x] * (1 - t)) + (b >= H ? 0 : srcX[b * W + x] * t);
}
console.log(`잘 맞은 줄 ${nGood}, 위아래로 채운 줄 ${nFill}`);
// 위아래로 부드럽게 (줄마다 들쭉날쭉하지 않게) + 머리 아래로 서서히 시작
const sig = 4, rad = 10, K = Array.from({ length: 2 * rad + 1 }, (_, i) => Math.exp(-((i - rad) ** 2) / (2 * sig * sig))), Ks = K.reduce((a, b) => a + b);
const sm = new Float32Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  let acc = 0; for (let i = -rad; i <= rad; i++) acc += K[i + rad] * srcX[Math.min(H - 1, Math.max(0, y + i)) * W + x];
  sm[y * W + x] = acc / Ks;
}
const fit = { width: W, height: H, data: new Uint8ClampedArray(W * H * 4) };
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) sample(al, sm[y * W + x], y, fit.data, (y * W + x) * 4);
writePng(`${base}-fit.png`, fit);

// 확인용: [AI 원본 + 윤곽선] [맞춘 결과 + 윤곽선] [맞춘 결과]
const cmp = { width: W * 3, height: H, data: new Uint8ClampedArray(W * 3 * H * 4) };
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = (y * W + x) * 4, edge = isMask(mask.data, i) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !isMask(mask.data, ((y + dy) * W + x + dx) * 4));
  [al, fit, fit].forEach((im, k) => { const o = (y * W * 3 + k * W + x) * 4; cmp.data.set(im.data.subarray(i, i + 4), o); if (edge && k < 2) cmp.data.set([255, 0, 0, 255], o); });
}
writePng(`${base}-cmp.png`, cmp);
console.log(`${name}: 윤곽 일치 AI 그대로 ${(iou(al) * 100).toFixed(1)}% → 맞춘 뒤 ${(iou(fit) * 100).toFixed(1)}%`);
