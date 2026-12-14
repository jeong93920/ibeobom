// 옷 이미지를 마네킹 위 어디에, 몇 cm로 그릴지 계산한다.
//
// calculateGarmentPlacement는 C(sehun)의 PR #48 server/size/placement.ts와 입력·출력이
// 같은 임시 함수다. #48이 합쳐지고 공통 타입 위치(#46)가 정해지면 그쪽 함수를 가져다
// 쓰고 이 함수는 지운다. outfit.ts의 dress()는 계산 함수를 인자로 받으니 바꾸기 쉽다.
//
// measureGarmentImage, fitToMeasure는 여기서 새로 추가한 부분이다. 이미지 상자 높이를 총장으로
// 보면 긴소매 단독컷처럼 소매가 밑단 아래로 내려온 사진에서 옷이 작게 그려지고, 사진 속 비율이
// 실측과 조금씩 달라서 몸통 폭도 틀어진다. 그래서 사진에서 밑단 위치와 몸통 폭을 재서 맞춘다.
// C의 함수에 같이 넣을지는 sehun과 이야기해서 정하기.

import type { MannequinGeometry } from './body.ts';
import type { RgbaImage } from './cutout.ts';

// ---- PR #48 shared/size-types.ts와 같은 모양 ----

export type GarmentCategory = 'top' | 'bottom' | 'outer';

export interface TopMeasurements {
  length: number;
  shoulder?: number;
  chest?: number;
  sleeve?: number;
}

export interface BottomMeasurements {
  length: number;
  waist?: number;
  thigh?: number;
  rise?: number;
  hem?: number;
  hip?: number;
}

export type SizeTable =
  | { category: 'top' | 'outer'; unit: 'cm'; sizes: Record<string, TopMeasurements> }
  | { category: 'bottom'; unit: 'cm'; sizes: Record<string, BottomMeasurements> };

export interface GarmentPlacementInput {
  category: GarmentCategory;
  sizeTable?: SizeTable | null;
  selectedSize: string;
  /** 배경 제거 후 잘라낸 옷 이미지 크기 (px) */
  imageWidth: number;
  imageHeight: number;
  mannequin: MannequinGeometry;
}

export interface GarmentPlacementResult {
  widthCm: number;
  heightCm: number;
  xCm: number;
  yCm: number;
  usedFallback: boolean;
}

export type PlaceFn = (input: GarmentPlacementInput) => GarmentPlacementResult;

// ---- 임시 계산 함수 (#48과 같은 동작) ----

/** 실측표가 없을 때 쓰는 종류별 기본 총장. #48과 같은 값 */
export const DEFAULT_LENGTH_CM: Record<GarmentCategory, number> = { top: 65, bottom: 100, outer: 75 };

export const calculateGarmentPlacement: PlaceFn = (input) => {
  const { category, sizeTable, selectedSize, imageWidth, imageHeight, mannequin } = input;
  if (!(imageWidth > 0 && imageHeight > 0)) throw new Error('유효하지 않은 이미지 크기');
  if (sizeTable && sizeTable.category !== category) throw new Error('의류 종류와 실측표 종류 불일치');

  const measured = sizeTable?.sizes[selectedSize]?.length;
  const hasLength = typeof measured === 'number' && Number.isFinite(measured) && measured > 0;
  const heightCm = hasLength ? measured : DEFAULT_LENGTH_CM[category];
  const widthCm = heightCm * (imageWidth / imageHeight);
  return {
    widthCm,
    heightCm,
    xCm: mannequin.centerXCm - widthCm / 2,
    yCm: category === 'bottom' ? mannequin.waistYCm : mannequin.shoulderYCm,
    usedFallback: !hasLength,
  };
};

// ---- 사진에서 잰 값으로 크기 맞추기 ----

/** 가운데 세로줄에서 좌우로 이어진 불투명 픽셀 폭 (px). 가운데가 비어 있으면 null */
function runThroughCenter(img: RgbaImage, row: number): number | null {
  const { width: w, data } = img;
  const opaque = (x: number) => data[(row * w + x) * 4 + 3] > 16;
  const cx = Math.floor(w / 2);
  if (!opaque(cx)) return null;
  let left = cx;
  let right = cx;
  while (left > 0 && opaque(left - 1)) left--;
  while (right < w - 1 && opaque(right + 1)) right++;
  return right - left + 1;
}

/** 가운데 세로줄에서 위에서부터 이어진 불투명 픽셀이 끝나는 줄 (상의 밑단) */
function hemRow(img: RgbaImage): number {
  const { width: w, height: h, data } = img;
  const cx = Math.floor(w / 2);
  let y = 0;
  while (y < h && data[(y * w + cx) * 4 + 3] <= 16) y++; // 목 파임 위쪽 빈 곳은 건너뜀
  while (y < h && data[(y * w + cx) * 4 + 3] > 16) y++;
  return y;
}

export interface GarmentImageMeasure {
  /** 몸통(상의 가슴 아래, 하의 허리 밴드) 폭 / 이미지 폭. 잴 수 없으면 null */
  widthRatio: number | null;
  /** 총장에 해당하는 높이 / 이미지 높이. 하의는 1 */
  lengthRatio: number;
}

/**
 * 잘라낸 옷 이미지에서 실측과 맞춰 볼 길이를 잰다. 상품을 담을 때 한 번 재서 저장해 둔다.
 *
 * 긴소매 단독컷은 소매가 밑단보다 아래로 내려와 있어서 이미지 높이가 총장보다 길다
 * (실제 상품에서 밑단이 이미지 높이의 87% 위치). 그래서 상의는 가운데 줄이 끝나는 곳을
 * 밑단으로 보고 그 높이를 총장으로 쓴다. 바지는 가운데가 가랑이라 이미지 높이를 그대로 쓴다.
 *
 * 몸통 폭은 상의면 총장의 60~95% 높이에서 잰 값 중 가장 좁은 것(소매가 몸통에 붙은 줄을 피하려고),
 * 하의면 허리 밴드 몇 줄의 가운데값.
 */
export function measureGarmentImage(img: RgbaImage, category: GarmentCategory): GarmentImageMeasure {
  const isBottom = category === 'bottom';
  const bodyPx = isBottom ? img.height : hemRow(img);
  const lengthRatio = bodyPx > img.height * 0.5 ? bodyPx / img.height : 1; // 이상하게 짧으면 안 믿음
  const rows = isBottom ? [0.02, 0.04, 0.06, 0.08] : [0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95];
  const base = isBottom ? img.height : img.height * lengthRatio;
  const runs = rows
    .map((r) => runThroughCenter(img, Math.min(img.height - 1, Math.round(base * r))))
    .filter((v): v is number => v !== null)
    .sort((a, b) => a - b);
  if (runs.length === 0) return { widthRatio: null, lengthRatio };
  const px = isBottom ? runs[Math.floor(runs.length / 2)] : runs[0];
  return { widthRatio: px / img.width, lengthRatio };
}

/** 가로를 맞출 때 쓰는 실측 항목. 상의·아우터는 가슴단면, 하의는 허리단면 */
export function widthMeasure(sizeTable: SizeTable | null | undefined, size: string): number | null {
  const m = sizeTable?.sizes[size];
  if (!m) return null;
  const v = sizeTable!.category === 'bottom' ? (m as BottomMeasurements).waist : (m as TopMeasurements).chest;
  return typeof v === 'number' && v > 0 ? v : null;
}

/** 이미지 비율로 정한 폭에서 이 범위를 벗어나면 잘못 잰 것으로 보고 원래 폭을 쓴다 */
export const WIDTH_FIT_LIMIT = { min: 0.7, max: 1.3 };

export interface FittedPlacement extends GarmentPlacementResult {
  /** 실측 가슴/허리단면으로 가로를 다시 맞췄는지 */
  widthFitted: boolean;
}

/**
 * calculateGarmentPlacement 결과를 사진에서 잰 값으로 다듬는다.
 * 1) 총장이 이미지 높이의 일부(lengthRatio)라면 이미지 전체를 그만큼 키운다 (비율 유지)
 * 2) 몸통 폭이 실측 단면과 같아지도록 가로만 다시 맞춘다
 * 2번 때문에 가로세로 배율이 달라질 수 있으니 그릴 때 이미지 비율을 고정하지 않아야 한다
 * (SVG면 preserveAspectRatio="none").
 */
export function fitToMeasure(
  placement: GarmentPlacementResult,
  opts: { measure?: GarmentImageMeasure | null; measureCm: number | null; centerXCm: number },
): FittedPlacement {
  const { measure, measureCm, centerXCm } = opts;
  const k = 1 / (measure?.lengthRatio || 1);
  const heightCm = placement.heightCm * k;
  let widthCm = placement.widthCm * k;
  let widthFitted = false;

  if (measureCm && measure?.widthRatio && !placement.usedFallback) {
    const fitted = measureCm / measure.widthRatio;
    const scale = fitted / widthCm;
    if (scale >= WIDTH_FIT_LIMIT.min && scale <= WIDTH_FIT_LIMIT.max) {
      widthCm = fitted;
      widthFitted = true;
    }
  }
  return { ...placement, heightCm, widthCm, xCm: centerXCm - widthCm / 2, widthFitted };
}
