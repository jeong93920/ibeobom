// 방바닥에 펼쳐 놓고 찍은 옷 사진에서 옷만 남긴다.
//
// removeSolidBackground는 쇼핑몰 단독컷용이라 배경이 한 가지 색이고 옷 말고는 아무것도 없다고 본다.
// 휴대폰으로 찍은 사진은 조명과 그림자 때문에 바닥 색이 자리마다 다르고, 가구나 발이 같이 찍힌다. 그래서
// 1) 바닥 색을 자리마다 따로 어림하고 2) 바닥이 아닌 덩어리 중 가운데의 큰 것(옷)만 남긴다.
import { contentBox, type CutoutOptions, type CutoutResult, type Rgb, type RgbaImage } from './cutout.ts';

const DEFAULT_TOLERANCE = 38;
/** 바닥 색을 따로 재는 칸의 크기 (긴 변을 몇 칸으로 나눌지) */
const CELLS = 32;

/** 사진 바깥쪽 테두리 띠에서 가장 흔한 색. 모서리에 물건이 있어도 바닥 색을 찾는다 */
function floorColor(img: RgbaImage): Rgb {
  const { width: w, height: h, data } = img;
  const band = Math.max(1, Math.round(Math.min(w, h) * 0.15));
  const bins = new Map<number, [number, number, number, number]>();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x >= band && x < w - band && y >= band && y < h - band) continue;
      const i = (y * w + x) * 4;
      const key = ((data[i] >> 5) << 6) | ((data[i + 1] >> 5) << 3) | (data[i + 2] >> 5);
      const bin = bins.get(key) ?? [0, 0, 0, 0];
      bin[0]++;
      for (let k = 0; k < 3; k++) bin[k + 1] += data[i + k];
      bins.set(key, bin);
    }
  }
  let best: [number, number, number, number] = [1, 255, 255, 255];
  for (const bin of bins.values()) if (bin[0] > best[0]) best = bin;
  return [best[1] / best[0], best[2] / best[0], best[3] / best[0]];
}

/** 자리마다의 바닥 색. 옷에 가린 칸은 둘레의 바닥 색으로 채운다 */
function floorField(img: RgbaImage, isFloor: Uint8Array, cell: number, fallback: Rgb): (x: number, y: number) => Rgb {
  const { width: w, height: h, data } = img;
  const gw = Math.ceil(w / cell);
  const gh = Math.ceil(h / cell);
  const sum = new Float64Array(gw * gh * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (!isFloor[p]) continue;
      const g = (Math.floor(y / cell) * gw + Math.floor(x / cell)) * 4;
      for (let k = 0; k < 3; k++) sum[g + k] += data[p * 4 + k];
      sum[g + 3]++;
    }
  }
  let grid: (Rgb | null)[] = [];
  for (let g = 0; g < gw * gh; g++) {
    const n = sum[g * 4 + 3];
    grid.push(n > cell * cell * 0.2 ? [sum[g * 4] / n, sum[g * 4 + 1] / n, sum[g * 4 + 2] / n] : null);
  }
  for (let round = 0; round < gw + gh && grid.includes(null); round++) {
    grid = grid.map((c, g) => {
      if (c) return c;
      const x = g % gw;
      const near = [x > 0 ? grid[g - 1] : null, x < gw - 1 ? grid[g + 1] : null, grid[g - gw] ?? null, grid[g + gw] ?? null].filter(
        (n): n is Rgb => n !== null,
      );
      return near.length ? ([0, 1, 2].map((k) => near.reduce((s, n) => s + n[k], 0) / near.length) as Rgb) : null;
    });
  }
  const at = (gx: number, gy: number) =>
    grid[Math.min(gh - 1, Math.max(0, gy)) * gw + Math.min(gw - 1, Math.max(0, gx))] ?? fallback;
  // 칸 경계가 티 나지 않게 이웃 네 칸을 섞는다
  return (x, y) => {
    const fx = x / cell - 0.5;
    const fy = y / cell - 0.5;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const [a, b, c, d] = [at(x0, y0), at(x0 + 1, y0), at(x0, y0 + 1), at(x0 + 1, y0 + 1)];
    return [0, 1, 2].map((k) => (a[k] * (1 - tx) + b[k] * tx) * (1 - ty) + (c[k] * (1 - tx) + d[k] * tx) * ty) as Rgb;
  };
}

interface Blob {
  id: number;
  area: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  cx: number;
  cy: number;
  /** 사진 가장자리에 닿은 픽셀 수 */
  border: number;
}

/** mask가 1인 픽셀을 이어진 덩어리로 나눈다 */
function blobsOf(mask: Uint8Array, w: number, h: number): { label: Int32Array; blobs: Blob[] } {
  const label = new Int32Array(w * h);
  const stack = new Int32Array(w * h);
  const blobs: Blob[] = [];
  for (let start = 0; start < w * h; start++) {
    if (!mask[start] || label[start]) continue;
    const b: Blob = { id: blobs.length + 1, area: 0, x0: w, y0: h, x1: 0, y1: 0, cx: 0, cy: 0, border: 0 };
    let top = 0;
    stack[top++] = start;
    label[start] = b.id;
    while (top > 0) {
      const i = stack[--top];
      const x = i % w;
      const y = (i - x) / w;
      b.area++;
      b.cx += x;
      b.cy += y;
      if (x < b.x0) b.x0 = x;
      if (x > b.x1) b.x1 = x;
      if (y < b.y0) b.y0 = y;
      if (y > b.y1) b.y1 = y;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) b.border++;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j < 0 || j >= w * h || !mask[j] || label[j]) continue;
        label[j] = b.id;
        stack[top++] = j;
      }
    }
    b.cx /= b.area;
    b.cy /= b.area;
    blobs.push(b);
  }
  return { label, blobs };
}

/** 클수록 옷 같다: 크고, 사진 가운데에 있고, 가장자리에서 잘리지 않은 덩어리 */
function garmentScore(b: Blob, w: number, h: number): number {
  const far = Math.hypot((b.cx - w / 2) / (w / 2), (b.cy - h / 2) / (h / 2));
  const cut = b.border / Math.max(1, 2 * (b.x1 - b.x0 + b.y1 - b.y0 + 2));
  return b.area * Math.max(0.02, 1 - far) * Math.max(0.1, 1 - cut * 3);
}

/** 바닥과 주변 물건을 지우고 옷만 남긴다. 결과 모양은 removeSolidBackground와 같다 */
export function cutFromFloor(img: RgbaImage, options: CutoutOptions = {}): CutoutResult {
  const { width: w, height: h } = img;
  const n = w * h;
  const tolerance = options.tolerance ?? DEFAULT_TOLERANCE;
  const data = new Uint8ClampedArray(img.data);
  const floor = floorColor(img);
  const cell = Math.max(4, Math.ceil(Math.max(w, h) / CELLS));
  const dist = new Float32Array(n);
  const isFloor = new Uint8Array(n);

  const measure = (colorAt: (x: number, y: number) => Rgb) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const c = colorAt(x, y);
        dist[i] = (Math.abs(data[i * 4] - c[0]) + Math.abs(data[i * 4 + 1] - c[1]) + Math.abs(data[i * 4 + 2] - c[2])) / 3;
        isFloor[i] = dist[i] < tolerance ? 1 : 0;
      }
    }
  };
  measure(() => floor);
  for (let round = 0; round < 3; round++) measure(floorField(img, isFloor, cell, floor));

  // 옷 안쪽의 바닥과 비슷한 무늬는 남긴다: 가장자리와 이어진 바닥만 바닥으로 본다
  const floors = blobsOf(isFloor, w, h);
  const open = new Set(floors.blobs.filter((b) => b.border > 0).map((b) => b.id));
  const things = new Uint8Array(n);
  for (let i = 0; i < n; i++) things[i] = open.has(floors.label[i]) ? 0 : 1;

  const { label, blobs } = blobsOf(things, w, h);
  let main: Blob | null = null;
  for (const b of blobs) if (!main || garmentScore(b, w, h) > garmentScore(main, w, h)) main = b;
  const garment = main;
  const keep = new Set<number>();
  if (garment) {
    // 바닥과 비슷한 색 때문에 옷이 몇 조각으로 나뉠 수 있어서, 옷 상자 안에 다 들어오는 조각은 같이 남긴다
    for (const b of blobs) {
      if (b.x0 >= garment.x0 && b.x1 <= garment.x1 && b.y0 >= garment.y0 && b.y1 <= garment.y1 && b.area > n * 0.0005) keep.add(b.id);
    }
    keep.add(garment.id);
  }

  let removed = 0;
  const gone = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (keep.has(label[i])) continue;
    gone[i] = 1;
    data[i * 4 + 3] = 0;
    removed++;
  }

  // 테두리 1~2px은 바닥색과 섞인 만큼 반투명하게
  const soft = tolerance * 2;
  for (let pass = 0; pass < 2; pass++) {
    const edge: number[] = [];
    for (let i = 0; i < n; i++) {
      if (gone[i]) continue;
      const x = i % w;
      if ((x > 0 && gone[i - 1]) || (x < w - 1 && gone[i + 1]) || (i >= w && gone[i - w]) || (i < n - w && gone[i + w])) edge.push(i);
    }
    for (const i of edge) {
      if (dist[i] < soft) data[i * 4 + 3] = Math.max(0, Math.round((255 * (dist[i] - tolerance)) / (soft - tolerance)));
      if (data[i * 4 + 3] < 128) gone[i] = 1;
    }
  }

  const image = { width: w, height: h, data };
  return { image, background: floor.map(Math.round) as Rgb, removedRatio: removed / n, box: contentBox(image) };
}
