// 피팅룸에서 지금 입고 있는 옷 상태와, 그걸 마네킹 위 그림 순서·위치로 바꾸는 부분.
// 화면(React)과 상관없는 순수 함수라서 상태는 항상 새 객체로 돌려준다.

import type { MannequinGeometry } from './body.ts';
import {
  calculateGarmentPlacement,
  fitToMeasure,
  widthMeasure,
  type FittedPlacement,
  type GarmentCategory,
  type GarmentImageMeasure,
  type PlaceFn,
  type SizeTable,
} from './placement.ts';

export interface FittingItem {
  id: string;
  category: GarmentCategory;
  sizeTable?: SizeTable | null;
  selectedSize: string;
  /** 배경 지우고 잘라낸 옷 이미지 정보 */
  image: {
    width: number;
    height: number;
    /** measureGarmentImage() 결과. 상품을 담을 때 한 번 재서 같이 저장해 둔다 */
    measure?: GarmentImageMeasure | null;
  };
}

export interface Outfit {
  worn: FittingItem[];
}

/** 아래에서 위로 그리는 순서. 신발은 아직 없음 (#21 코디 조합에서 추가) */
export const LAYER_ORDER: GarmentCategory[] = ['bottom', 'top', 'outer'];

export const emptyOutfit = (): Outfit => ({ worn: [] });

export function isWearing(outfit: Outfit, id: string): boolean {
  return outfit.worn.some((w) => w.id === id);
}

/** 누르면 입히고 다시 누르면 벗긴다. 같은 종류를 입고 있었으면 그 옷은 벗기고 바꿔 입힌다 */
export function toggleWear(outfit: Outfit, item: FittingItem): Outfit {
  if (isWearing(outfit, item.id)) return { worn: outfit.worn.filter((w) => w.id !== item.id) };
  return { worn: [...outfit.worn.filter((w) => w.category !== item.category), item] };
}

/** 입고 있는 옷의 사이즈를 바꾼다. 실측표에 없는 사이즈면 에러 */
export function changeSize(outfit: Outfit, id: string, size: string): Outfit {
  return {
    worn: outfit.worn.map((w) => {
      if (w.id !== id) return w;
      if (w.sizeTable && !(size in w.sizeTable.sizes)) throw new Error(`실측표에 없는 사이즈: ${size}`);
      return { ...w, selectedSize: size };
    }),
  };
}

export interface DressedLayer {
  item: FittingItem;
  placement: FittedPlacement;
  /** 작을수록 아래에 그린다 */
  z: number;
}

/**
 * 입은 옷들을 마네킹 좌표(cm) 위 위치·크기로 바꾸고 그릴 순서대로 정렬한다.
 * place에 C의 calculateGarmentPlacement를 넘기면 그걸로 계산한다.
 */
export function dress(outfit: Outfit, mannequin: MannequinGeometry, place: PlaceFn = calculateGarmentPlacement): DressedLayer[] {
  return outfit.worn
    .map((item) => {
      const base = place({
        category: item.category,
        sizeTable: item.sizeTable,
        selectedSize: item.selectedSize,
        imageWidth: item.image.width,
        imageHeight: item.image.height,
        mannequin,
      });
      const placement = fitToMeasure(base, {
        measure: item.image.measure,
        measureCm: widthMeasure(item.sizeTable, item.selectedSize),
        centerXCm: mannequin.centerXCm,
      });
      return { item, placement, z: LAYER_ORDER.indexOf(item.category) };
    })
    .sort((a, b) => a.z - b.z);
}
