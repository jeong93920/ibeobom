// 생김새는 AI, 몸 모양은 코드
// 1) Anny로 키·몸무게에 맞는 초록 윤곽을 만들고  2) AI가 그 윤곽대로 매장 마네킹을 그린 뒤
// 3) 코드가 AI 그림을 윤곽에 정확히 맞춘다: 발바닥·정수리·가운데를 맞추고, 높이마다 좌우로 늘이거나 줄인다
// node ai-fit.mjs <이름> <성별 m|f> <키cm> <몸무게kg> [--no-gen 이미 그린 그림 재사용]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { gen } from '../gen.mjs';
import { readPng, writePng } from '../png.mjs';

const [name, sex, cm, kg] = process.argv.slice(2);
// --smpl: 몸 윤곽을 Anny 대신 SMPL로 만든다 (로컬 전용. SMPL 파일은 라이선스상 밖으로 내보내지 않는다)
const SMPL = process.argv.includes('--smpl');
const DIR = SMPL ? 'fit-smpl' : 'fit'; mkdirSync(DIR, { recursive: true });
const base = `${DIR}/${name}`;
const STYLE = { m: 'sil-m170-90-ai-mask.png', f: '../v2-f-beige.png' };

if (!existsSync(`${base}-parts.png`)) {
  if (SMPL) execFileSync(process.env.PY || 'python3', ['../smpl/smpl_sil.py', sex, cm, kg, base], { stdio: ['ignore', 'inherit', 'ignore'] });
  else execFileSync('node', ['silhouette.mjs', sex === 'm' ? '0' : '1', cm, kg, base]);
}
// --shade: 초록 윤곽 대신 SMPL 몸을 회색으로 그린 3D 그림을 주고 그 자세 그대로 마네킹 사진으로 다시 그리게 한다.
// 팔 벌린 각도·어깨 높이·손 모양이 처음부터 몸과 맞아서, 뒤에서 억지로 늘릴 곳이 줄어든다
const SHADE = process.argv.includes('--shade');
// --ref=<사진>: 이미 잘 나온 마네킹 사진을 기준으로 주고, 같은 마네킹·같은 배경·같은 조명에서 몸매만 바꿔 그리게 한다
// (몸무게 단계별 사진끼리 재질·색·배경이 달라지지 않게)
const REF = (process.argv.find((a) => a.startsWith('--ref=')) || '').slice(6);
if (SHADE && REF && !existsSync(`${base}-raw.png`)) {
  await gen({
    images: [`${base}-shade.png`, REF], out: `${base}-raw.png`,
    prompt: `The second image is a product photo of a retail display ${sex === 'm' ? 'male' : 'female'} mannequin. The first image is a plain gray 3D render of a ${cm} cm, ${kg} kg ${sex === 'm' ? 'man' : 'woman'} standing in the same relaxed pose.
Recreate the photo of the SAME mannequin, changing ONLY its body shape to the body of the first image. Everything else must stay identical to the second image: the same matte light-beige material and exact color, the same featureless egg-shaped head, the same hands and feet style, the same soft studio lighting from the same direction, the same plain light-gray background with the same brightness, the same soft floor shadow, the same camera and framing.
The body must follow the first image EXACTLY: the same outline and size in the frame, the same head position, shoulder line, angle of the arms away from the torso, hand position, and the same width at every height (shoulders, arms, chest, belly, waist, hips, thighs, calves). Do not slim, idealize or re-pose anything; a heavy body stays heavy with a soft round belly, a thin body stays thin.
One single seamless piece: no seams, joint lines or grooves, no nipples, no face, no ears. The groin is a simple smooth rounded shape. No clothes, no stand, no text.`,
  });
}
if (SHADE && !existsSync(`${base}-raw.png`)) {
  await gen({
    images: [`${base}-shade.png`, `../v2-${sex}-beige.png`], out: `${base}-raw.png`,
    prompt: `The first image is a plain gray 3D render of a ${cm} cm, ${kg} kg ${sex === 'm' ? 'man' : 'woman'} standing in a relaxed pose. Keep EXACTLY its pose, outline and size in the frame: the same head size and position, the same shoulder line, the same angle of the arms away from the torso, the same hand position and the same width at every height (shoulders, arms, chest, belly, waist, hips, thighs, calves). Do not slim, idealize or re-pose anything.
The second image shows the visual style only (ignore its body shape and pose).
Repaint the first image as a photorealistic product photo of a retail display ${sex === 'm' ? 'male' : 'female'} mannequin with exactly that body and pose: smooth matte light-beige fiberglass, featureless egg-shaped head with no face, no ears, no hair, ${sex === 'm' ? 'no nipples' : 'smooth molded chest with no nipples'}, relaxed hands with the fingers together, both feet flat on the floor with simple smooth toes. The mannequin is cast as ONE single seamless piece: absolutely no seams, joint lines, part lines or grooves anywhere, especially not at the shoulders, upper arms, wrists, waist, hips or ankles (unlike the style image). The groin is a simple smooth rounded shape with no crease or split. Soft even studio lighting, plain light-gray background, soft floor shadow. No clothes, no stand, no text.`,
  });
}
if (!existsSync(`${base}-raw.png`)) {
  await gen({
    images: [`${base}-mask.png`, STYLE[sex]], out: `${base}-raw.png`,
    prompt: `The first image is a flat green silhouette: the EXACT body outline of a ${cm} cm, ${kg} kg ${sex === 'm' ? 'man' : 'woman'}. Follow its left and right edges at every height: shoulders, arms, belly, waist, hips, thighs and calves must be exactly as wide as the silhouette. Keep everything as wide as the silhouette, including belly, hips, thighs and upper arms: do not slim or idealize anything. These are average Korean (East Asian) adult proportions: the head is as large as the silhouette's head (about 1/7.25 of the height, larger than a typical Western mannequin head) and the legs are as long as in the silhouette, not longer. Keep the top of the head and the soles of the feet on the same rows, and keep the body centered where it is. Completely repaint the silhouette: nothing green may remain.
The second image shows the visual style only (ignore its body shape).
Render a photorealistic product photo of a retail display ${sex === 'm' ? 'male' : 'female'} mannequin with exactly that body: smooth seamless matte light-beige fiberglass, featureless egg-shaped head with no face, no ears, no hair, ${sex === 'm' ? 'no nipples' : 'smooth molded chest with no nipples'}, relaxed hands with fingers together, both feet flat on the floor, arms hanging like the silhouette. Soft even studio lighting, plain light-gray background, soft floor shadow. No clothes, no stand, no text.`,
  });
}

const isFig = (d, i) => d[i] - d[i + 2] > 14 && !(d[i] > 245 && d[i + 1] > 245 && d[i + 2] > 245); // 살구색 마네킹
const isMask = (d, i) => d[i] === 0 && d[i + 1] === 255;
const mask = readPng(`${base}-mask.png`), raw = readPng(`${base}-raw.png`), parts = readPng(`${base}-parts.png`);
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
  for (let i = 0; i < W * H; i++) { const a = tmask[i], b = isFig(img.data, i * 4); if (a && b) I++; if (a || b) U++; }
  return I / U;
}

const runs = (img, test, y) => {
  const r = []; let st = -1;
  for (let x = 0; x <= W; x++) { const on = x < W && test(img.data, (y * W + x) * 4); if (on && st < 0) st = x; if (!on && st >= 0) { if (x - st >= 3) r.push([st, x]); st = -1; } }
  return r;
};
// 1단계: 발바닥·정수리·가운데 맞추기 (크기는 위아래 길이로)
const A = box(raw, isFig), M = box(mask, isMask);
const s = (M.y1 - M.y0) / (A.y1 - A.y0), cxA = (A.x0 + A.x1) / 2, cxM = (M.x0 + M.x1) / 2;
const al = { width: W, height: H, data: new Uint8ClampedArray(W * H * 4) };
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) sample(raw, cxA + (x - cxM) / s, A.y1 + (y - M.y1) / s, al.data, (y * W + x) * 4);

// 2단계: 높이마다 좌우 맞추기. 한 줄에서 몸이 있는 구간(팔|몸통|팔, 다리|다리)을 찾아
// AI 구간 경계를 윤곽 구간 경계로 옮기는 지도를 만들고, 위아래로 부드럽게 이은 뒤 다시 그린다
// 1.5단계: 머리 길이 맞추기. 목(가장 가는 줄)을 찾아 정수리~목은 윤곽 머리 길이에, 목~발은 나머지에 맞춘다
const outerW = (img, f, y) => { const r = runs(img, f, y); return r.length ? r[r.length - 1][1] - r[0][0] : 0; };
const neckRow = (img, f) => { let best = -1, bw = 1e9; for (let y = Math.round(M.y0 + (M.y1 - M.y0) * 0.09); y <= M.y0 + (M.y1 - M.y0) * 0.2; y++) { const w = outerW(img, f, y); if (w > 0 && w < bw) { bw = w; best = y; } } return best; };
const nA = neckRow(al, isFig), nM = neckRow(mask, isMask);
{
  const src = { ...al, data: al.data.slice() };
  for (let y = 0; y < H; y++) {
    const sy = y <= nM ? M.y0 + (y - M.y0) * (nA - M.y0) / (nM - M.y0) : nA + (y - nM) * (M.y1 - nA) / (M.y1 - nM);
    for (let x = 0; x < W; x++) sample(src, x, sy, al.data, (y * W + x) * 4);
  }
  console.log(`머리 길이 ${((nM - M.y0) / (nA - M.y0)).toFixed(2)}배`);
}
// 1.7단계: 어깨 높이 맞추기. 줄마다 좌우로만 맞추면, SMPL 어깨선이 사진보다 높을 때 그 줄의 목을 옆으로 늘려
// 어깨를 채우게 되어 쇄골·승모근이 찌그러진다. 그래서 먼저 세로로: 기둥(열)마다 사진 어깨 윗선을 윤곽 어깨 윗선 높이로 옮기고,
// 가슴 높이(yB)부터는 그대로 둔다. 사진과 윤곽의 어깨 폭이 달라 열은 가운데에서 폭 비율로 짝짓는다
{
  const topIn = (img, f, x, y0, y1) => { for (let y = y0; y < y1; y++) if (f(img.data, (y * W + x) * 4)) return y; return -1; };
  const half = (img, f, y0, y1) => { let m = 0; for (let y = y0; y < y1; y++) { const r = runs(img, f, y); if (r.length) m = Math.max(m, cxM - r[0][0], r[r.length - 1][1] - cxM); } return m; };
  const Hb = M.y1 - M.y0, yB = Math.round(nM + 0.17 * Hb), y0 = nM + 2;
  const k = half(mask, isMask, y0, Math.round(nM + 0.1 * Hb)) / half(al, isFig, y0, Math.round(nM + 0.1 * Hb));
  const dy = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const tA = topIn(al, isFig, x, y0, yB - 10), xm = Math.round(cxM + (x - cxM) * k);
    const tM = xm >= 0 && xm < W ? topIn(mask, isMask, xm, y0, yB - 10) : -1;
    if (tA >= 0 && tM >= 0) dy[x] = tA - tM; // 양수: 윤곽 어깨가 더 높다
  }
  const sm = new Float32Array(W); for (let x = 0; x < W; x++) { let a = 0, n = 0; for (let i = -12; i <= 12; i++) { const j = x + i; if (j >= 0 && j < W) { a += dy[j]; n++; } } sm[x] = a / n; }
  const src = { ...al, data: al.data.slice() };
  for (let x = 0; x < W; x++) {
    if (!sm[x]) continue;
    const tA = topIn(src, isFig, x, y0, yB - 10); if (tA < 0) continue; const tM = tA - sm[x];
    for (let y = y0 - 20; y < yB; y++) {
      const sy = y >= tM ? tA + (y - tM) * (yB - tA) / (yB - tM) : y + sm[x] * Math.max(0, Math.min(1, (y - (y0 - 20)) / 20));
      sample(src, x, sy, al.data, (y * W + x) * 4);
    }
  }
  console.log(`어깨 높이 최대 ${Math.max(...sm).toFixed(0)}px 올림`);
}
// 머리: 윤곽은 귀가 튀어나온 사람 머리라 줄마다 맞추면 울퉁불퉁해진다.
// 이마 높이에서 폭 비율을 하나 구해 머리 전체를 그 비율로 가로로 키운다 (모양은 AI 그대로)
const headEnd = nM;
let headScale = 1;
{
  const y = Math.round(M.y0 + (nM - M.y0) * 0.25), m0 = outerW(mask, isMask, y), a0 = outerW(al, isFig, y);
  if (m0 && a0) headScale = Math.min(1.6, Math.max(0.8, m0 / a0));
  console.log(`머리 폭 ${headScale.toFixed(2)}배`);
}
// 몸: 팔과 나머지 몸을 따로 그린 그림(parts)에서 줄마다 목표 구간을 만든다.
// 무거운 몸은 팔이 몸통에 파묻혀 정면에서 몸통 옆선이 가려지므로, 몸통은 가려진 부분까지 넣은 폭을 쓰고
// 팔은 자기 두께 그대로 몸통 바깥(GAP 띄워서)에 둔다. AI 그림에서 팔이 떨어져 보이는 줄에만 쓴다.
const GAP = 5, PD = parts.data;
const tmask = new Uint8Array(W * H); // 최종 목표 윤곽 (일치율·확인용)
function target(y, armsApart) {
  const aL = [1e9, -1], aR = [1e9, -1], g = []; let st = -1, any0 = 1e9, any1 = -1;
  for (let x = 0; x <= W; x++) {
    const i = (y * W + x) * 4, arm = x < W && PD[i] > 127, bod = x < W && PD[i + 1] > 127;
    if (arm || bod) { any0 = Math.min(any0, x); any1 = Math.max(any1, x + 1); }
    if (arm) { const s2 = x < cxM ? aL : aR; s2[0] = Math.min(s2[0], x); s2[1] = Math.max(s2[1], x + 1); }
    if (bod && st < 0) st = x; if (!bod && st >= 0) { if (x - st >= 3) g.push([st, x]); st = -1; }
  }
  if (any1 < 0) return [];
  if (!armsApart || !g.length) return runs(parts, (d, i) => d[i] > 127 || d[i + 1] > 127, y);
  const out = [];
  if (SMPL) { // SMPL은 팔이 어깨 근처에서만 몸통에 겹친다: 밀어내지 않고 보이는 경계(팔 안쪽 선)를 몸통 시작으로 쓴다
    const gg = g.map((r) => [...r]);
    if (aL[1] >= 0) { gg[0][0] = Math.max(gg[0][0], aL[1]); out.push(aL); }
    if (aR[1] >= 0) gg[gg.length - 1][1] = Math.min(gg[gg.length - 1][1], aR[0]);
    out.push(...gg.filter((r) => r[1] > r[0])); if (aR[1] >= 0) out.push(aR);
    return out;
  }
  if (aL[1] >= 0) { const r = Math.min(aL[1], g[0][0] - GAP); out.push([r - (aL[1] - aL[0]), r]); }
  out.push(...g);
  if (aR[1] >= 0) { const l = Math.max(aR[0], g[g.length - 1][1] + GAP); out.push([l, l + (aR[1] - aR[0])]); }
  return out;
}
const srcX = new Float32Array(W * H), good = new Uint8Array(H), body = new Uint8Array(H);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) srcX[y * W + x] = x;
  let ra = runs(al, isFig, y), rm;
  if (y <= headEnd) { // 머리 줄은 바깥 폭만 같은 비율로
    if (!ra.length) continue;
    const a0 = [ra[0][0], ra[ra.length - 1][1]], c = (a0[0] + a0[1]) / 2, hw = (a0[1] - a0[0]) / 2 * headScale;
    rm = [[c - hw, c + hw]]; ra = [a0];
  } else {
    rm = target(y, ra.length >= 3);
    if (rm.length) for (const [l, r] of rm) for (let x = Math.max(0, Math.round(l)); x < Math.min(W, Math.round(r)); x++) tmask[y * W + x] = 1;
    if (!ra.length || !rm.length) continue;
    if (ra.length === 1 && rm.length > 1) rm = [[rm[0][0], rm[rm.length - 1][1]]];
  }
  body[y] = 1;
  if (y <= headEnd) for (const [l, r] of rm) for (let x = Math.max(0, Math.round(l)); x < Math.min(W, Math.round(r)); x++) tmask[y * W + x] = 1;
  if (ra.length !== rm.length) continue; // 구간 짝이 안 맞는 줄은 아래에서 위아래 줄로 채운다
  const kOut = [0, ...rm.flat(), W - 1], kSrc = [0, ...ra.flat(), W - 1];
  let bad = false;
  for (let k = 1; k < kOut.length - 2; k++) { const r = (kOut[k + 1] - kOut[k] + 1) / (kSrc[k + 1] - kSrc[k] + 1); if (r < 0.3 || r > 3) bad = true; }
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
// 발: SMPL 발은 발끝이 바깥으로 벌어져 있고 발가락 모양도 달라 줄마다 맞추면 발목 안쪽이 파인다.
// 발목 높이(발바닥에서 키의 6%) 아래는 발목 줄의 좌우 맞춤을 그대로 써서 AI가 그린 발 모양을 그대로 둔다
{
  const yA = Math.round(M.y1 - 0.06 * (M.y1 - M.y0));
  for (let y = yA + 1; y < H; y++) srcX.copyWithin(y * W, yA * W, yA * W + W);
}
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
  const i = (y * W + x) * 4, edge = tmask[y * W + x] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !tmask[(y + dy) * W + x + dx]);
  [al, fit, fit].forEach((im, k) => { const o = (y * W * 3 + k * W + x) * 4; cmp.data.set(im.data.subarray(i, i + 4), o); if (edge && k < 2) cmp.data.set([255, 0, 0, 255], o); });
}
writePng(`${base}-cmp.png`, cmp);
console.log(`${name}: 윤곽 일치 AI 그대로 ${(iou(al) * 100).toFixed(1)}% → 맞춘 뒤 ${(iou(fit) * 100).toFixed(1)}%`);
