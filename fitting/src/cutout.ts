// 옷 이미지 준비: 단독컷 고르기 + 단색 배경 지우기
//
// 캔버스나 sharp 같은 환경에 묶이지 않게 RGBA 픽셀 배열만 받는다.
// 브라우저에서는 ctx.getImageData()의 결과를 그대로 넘기면 된다.
//
// 12/12 실제 상품 11개를 본 결과 단독컷은 3개뿐이었고, 착용컷에 배경 제거를 하면
// 모델이 통째로 남는다 (fitting/prototype/README.md 참고). 그래서 여기서는
// 1) 단독컷처럼 보이는 이미지를 고르고 2) 그 이미지의 단색 배경만 지운다.
// 판별은 규칙 기반이라 틀릴 수 있고, 사용자가 이미지를 직접 바꿀 수 있어야 한다.

export interface RgbaImage {
  width: number;
  height: number;
  /** 길이 width * height * 4, RGBA 순서 */
  data: Uint8ClampedArray;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Rgb = [number, number, number];

export interface CutoutOptions {
  /** 배경색과 채널별 평균 차이가 이 값보다 작으면 배경으로 본다 */
  tolerance?: number;
}

export interface CutoutResult {
  /** 배경 픽셀의 알파를 0으로 바꾼 새 이미지 (입력은 바꾸지 않음) */
  image: RgbaImage;
  background: Rgb;
  /** 지운 픽셀 비율 (0~1) */
  removedRatio: number;
  /** 남은 부분(옷)을 감싸는 상자. 다 지워졌으면 null */
  box: Box | null;
}

const DEFAULT_TOLERANCE = 38;

function pixelAt(data: Uint8ClampedArray, i: number): Rgb {
  return [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
}

function colorDistance(a: Rgb, b: Rgb): number {
  return (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])) / 3;
}

function borderIndexes(width: number, height: number): number[] {
  const out: number[] = [];
  for (let x = 0; x < width; x++) out.push(x, (height - 1) * width + x);
  for (let y = 1; y < height - 1; y++) out.push(y * width, y * width + width - 1);
  return out;
}

/** 네 모서리 평균을 배경색으로 본다 */
export function estimateBackground(img: RgbaImage): Rgb {
  const { width: w, height: h, data } = img;
  const corners = [0, w - 1, (h - 1) * w, h * w - 1].map((i) => pixelAt(data, i));
  return [0, 1, 2].map((k) => Math.round(corners.reduce((s, c) => s + c[k], 0) / 4)) as Rgb;
}

/** 알파가 alphaMin보다 큰 픽셀을 감싸는 상자 */
export function contentBox(img: RgbaImage, alphaMin = 16): Box | null {
  const { width: w, height: h, data } = img;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > alphaMin) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  return { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

/**
 * 가장자리에서 시작해 이어진 배경색 픽셀만 지운다.
 * 옷 안쪽에 배경과 같은 색(흰 무늬 등)이 있어도 가장자리와 이어지지 않으면 남는다.
 * 지운 뒤 옷 테두리 1~2px은 배경색과 섞인 정도만큼 반투명하게 만들어서 흰 테두리가 덜 보이게 한다.
 */
export function removeSolidBackground(img: RgbaImage, options: CutoutOptions = {}): CutoutResult {
  const { width: w, height: h } = img;
  const n = w * h;
  const tolerance = options.tolerance ?? DEFAULT_TOLERANCE;
  const data = new Uint8ClampedArray(img.data);
  const background = estimateBackground(img);
  const [br, bg, bb] = background;
  // 픽셀마다 배열을 만들지 않게 거리를 바로 계산 (600px 이미지에서 몇 배 빨라짐)
  const dist = (i: number) =>
    (Math.abs(data[i * 4] - br) + Math.abs(data[i * 4 + 1] - bg) + Math.abs(data[i * 4 + 2] - bb)) / 3;

  const removedMask = new Uint8Array(n);
  const queued = new Uint8Array(n);
  const stack = new Int32Array(n);
  let top = 0;
  const push = (i: number) => {
    if (!queued[i]) {
      queued[i] = 1;
      stack[top++] = i;
    }
  };
  for (const i of borderIndexes(w, h)) push(i);

  let removed = 0;
  while (top > 0) {
    const i = stack[--top];
    if (dist(i) >= tolerance) continue;
    removedMask[i] = 1;
    data[i * 4 + 3] = 0;
    removed++;
    const x = i % w;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (i >= w) push(i - w);
    if (i < n - w) push(i + w);
  }

  // 테두리 정리: 지운 픽셀 바로 옆인데 배경색에 가까운 픽셀은 그만큼 투명하게
  const soft = tolerance * 2.5;
  for (let pass = 0; pass < 2; pass++) {
    const edge: number[] = [];
    for (let i = 0; i < n; i++) {
      if (removedMask[i]) continue;
      const x = i % w;
      const nearRemoved =
        (x > 0 && removedMask[i - 1]) ||
        (x < w - 1 && removedMask[i + 1]) ||
        (i >= w && removedMask[i - w]) ||
        (i < n - w && removedMask[i + w]);
      if (nearRemoved) edge.push(i);
    }
    for (const i of edge) {
      const d = dist(i);
      if (d < soft) data[i * 4 + 3] = Math.round((255 * (d - tolerance)) / (soft - tolerance)) || 0;
      // 다음 줄 정리를 위해 이번 줄을 지운 것으로 표시 (거의 투명한 픽셀만)
      if (data[i * 4 + 3] < 128) removedMask[i] = 1;
    }
  }

  const image = { width: w, height: h, data };
  return { image, background, removedRatio: removed / n, box: contentBox(image) };
}

/** 지운 결과에서 옷 부분만 잘라낸 새 이미지 */
export function cropTo(img: RgbaImage, box: Box): RgbaImage {
  const data = new Uint8ClampedArray(box.width * box.height * 4);
  for (let y = 0; y < box.height; y++) {
    const from = ((box.y + y) * img.width + box.x) * 4;
    data.set(img.data.subarray(from, from + box.width * 4), y * box.width * 4);
  }
  return { width: box.width, height: box.height, data };
}

// ---------------------------------------------------------------------------
// 단독컷 판별

export interface FlatLayCheck {
  flatLay: boolean;
  /** 흰 배경 앞의 흰 옷처럼 옷 색이 배경과 비슷해서 옷까지 지워짐 */
  leaked: boolean;
  /** 클수록 단독컷에 가깝다 (0~1). 여러 장 중 고를 때 쓴다 */
  score: number;
  /** 단독컷이 아니라고 본 이유. 화면이나 기록에 그대로 보여줄 수 있게 한국어로 */
  reasons: string[];
  cutout: CutoutResult;
}

/** 살색 범위 (YCbCr). 베이지 옷도 걸리기 때문에 단독으로 쓰지 않고 위쪽과 전체를 비교한다 */
export function isSkinTone([r, g, b]: Rgb): boolean {
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const cb = 128 - 0.1687 * r - 0.3313 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.4187 * g - 0.0813 * b;
  return y > 70 && cb >= 80 && cb <= 130 && cr >= 135 && cr <= 175;
}

function skinRatio(img: RgbaImage, box: Box): number {
  let skin = 0;
  let total = 0;
  for (let y = box.y; y < box.y + box.height; y++) {
    for (let x = box.x; x < box.x + box.width; x++) {
      const i = y * img.width + x;
      if (img.data[i * 4 + 3] === 0) continue;
      total++;
      if (isSkinTone(pixelAt(img.data, i))) skin++;
    }
  }
  return total ? skin / total : 0;
}

/**
 * 배경과 함께 옷까지 지워졌는지 본다. 오차를 줄였을 때 남는 부분이 크게 늘면 옷이 지워진 것이다.
 * 실제 상품 사진에서 깨끗한 단독컷은 1.05배, 1.4배까지만 늘었고 조각난 흰 티는 1.8배, 2.4배 늘었다.
 */
function garmentLeaked(img: RgbaImage, cutout: CutoutResult): boolean {
  const kept = 1 - cutout.removedRatio;
  return [[20, 1.3], [12, 1.6]].some(
    ([tolerance, growth]) => 1 - removeSolidBackground(img, { tolerance }).removedRatio > kept * growth,
  );
}

/**
 * 한 장이 옷만 찍힌 단독컷인지 본다. 기준은 실제 상품 이미지를 보고 정했다.
 * - 가장자리가 거의 한 가지 색 (스튜디오 배경)
 * - 지우고 남은 옷이 이미지 가장자리에 닿지 않음 (착용컷은 보통 다리나 머리가 잘림)
 * - 남은 부분 위쪽이 살색 위주가 아님 (얼굴, 목)
 */
export function checkFlatLay(img: RgbaImage, options: CutoutOptions = {}): FlatLayCheck {
  const tolerance = options.tolerance ?? DEFAULT_TOLERANCE;
  const reasons: string[] = [];
  const cutout = removeSolidBackground(img, { tolerance });
  const { box, background } = cutout;

  const border = borderIndexes(img.width, img.height);
  const uniform =
    border.filter((i) => colorDistance(pixelAt(img.data, i), background) < tolerance).length / border.length;
  if (uniform < 0.95) reasons.push('배경이 한 가지 색이 아님');

  if (!box) {
    reasons.push('지우고 나니 남은 부분이 없음');
    return { flatLay: false, leaked: false, score: 0, reasons, cutout };
  }

  const marginX = Math.ceil(img.width * 0.01);
  const marginY = Math.ceil(img.height * 0.01);
  const touches =
    box.x < marginX ||
    box.y < marginY ||
    box.x + box.width > img.width - marginX ||
    box.y + box.height > img.height - marginY;
  if (touches) reasons.push('옷이 사진 가장자리에서 잘림');

  if (cutout.removedRatio < 0.25) reasons.push('배경이 너무 적음 (확대컷일 수 있음)');
  if (cutout.removedRatio > 0.95) reasons.push('남은 부분이 너무 작음');

  const top: Box = { ...box, height: Math.max(1, Math.round(box.height * 0.2)) };
  const topSkin = skinRatio(cutout.image, top);
  const allSkin = skinRatio(cutout.image, box);
  const personLike = topSkin > 0.15 && topSkin > allSkin * 1.8;
  if (personLike) reasons.push('위쪽에 살색이 많음 (모델 착용컷일 수 있음)');

  // 배경이 고르지 않은 사진은 오차를 줄이면 배경이 남아서 판단할 수 없다
  const leaked = reasons.length === 0 && garmentLeaked(img, cutout);
  if (leaked) reasons.push('옷 색이 배경과 비슷해서 옷까지 지워짐');

  const score =
    (Math.min(1, uniform / 0.95) * 0.4 +
      (touches ? 0 : 0.3) +
      (personLike ? 0 : 0.3)) *
    (cutout.removedRatio < 0.25 || cutout.removedRatio > 0.95 ? 0.5 : 1);

  return { flatLay: reasons.length === 0, leaked, score: Math.round(score * 100) / 100, reasons, cutout };
}

export interface FlatLayPick {
  /** 고른 이미지의 순서. 단독컷이 없으면 null */
  index: number | null;
  checks: FlatLayCheck[];
}

/** 상품 이미지 여러 장 중 단독컷 하나를 고른다. 여러 장이면 점수가 높은 것, 같으면 앞쪽 */
export function pickFlatLay(images: RgbaImage[], options: CutoutOptions = {}): FlatLayPick {
  const checks = images.map((img) => checkFlatLay(img, options));
  let index: number | null = null;
  checks.forEach((c, i) => {
    if (c.flatLay && (index === null || c.score > checks[index].score)) index = i;
  });
  return { index, checks };
}
