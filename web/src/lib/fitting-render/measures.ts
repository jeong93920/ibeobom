// 장바구니 옷 실측(공통 형식, 단면 cm)을 옷 윤곽 계산(public/mannequin/garment.js)에 넣을 값으로.
// 쇼핑몰 실측표에 없는 항목은 흔한 비율로 채운다. 총장은 꼭 있어야 한다.
import type { GarmentCategory, SizeTable } from '../../../../shared/size-types.ts';

export type OutlineMeasures = Record<string, number | boolean>;

const SHORT_SLEEVE = /반팔|반소매|숏\s*슬리브|short\s*sleeve|민소매|나시|슬리브리스/i;
const BAND = /밴딩|조거|스웨트|트레이닝|jogger|sweat/i;

export function outlineMeasures(
  category: GarmentCategory,
  table: SizeTable | null,
  size: string,
  name: string,
): OutlineMeasures | null {
  const row = table?.sizes[size] as Record<string, number | undefined> | undefined;
  const length = row?.length;
  if (!row || !length || length < 20 || length > 150) return null;
  if (category === 'bottom') {
    const waist = row.waist ?? 38;
    const hip = row.hip ?? waist + 12;
    const thigh = row.thigh ?? hip * 0.6;
    return {
      length,
      waist,
      hip,
      thigh,
      rise: row.rise ?? (length < 70 ? 30 : 28),
      hem: row.hem ?? thigh * (length < 70 ? 0.95 : 0.7),
      band: BAND.test(name),
    };
  }
  const chest = row.chest ?? 55;
  return {
    length,
    chest,
    shoulder: row.shoulder ?? chest * 0.9,
    sleeve: row.sleeve ?? (SHORT_SLEEVE.test(name) ? 22 : category === 'outer' ? 63 : 60),
  };
}

/** 실측 없는 옷의 그림을 저장할 때 쓰는 사이즈 이름. 나중에 실측이 들어오면 이름이 달라져서 실측으로 새로 입힌다 */
export const STANDARD_SIZE = '보통 치수';
const WIDE = /와이드|벌룬|배기|카고|커브드|wide/i;
const SHORTS = /반바지|쇼츠|숏\s*팬츠|숏팬츠|버뮤다|하프\s*팬츠|shorts/i;

/**
 * 실측이 없는 옷에 쓰는 보통 치수 (단면 cm). 그 옷의 진짜 치수가 아니라서 화면에 꼭 밝힌다.
 * 사이즈마다 다르게 지어내지 않고, 어느 사이즈든 같은 값을 쓴다.
 */
export function standardMeasures(category: GarmentCategory, name: string): OutlineMeasures {
  const row = category === 'bottom' ? { length: SHORTS.test(name) ? 50 : 103, waist: 40, ...(WIDE.test(name) && { thigh: 34, hem: 28 }) } : category === 'outer' ? { length: 70, chest: 60 } : { length: 70, chest: 56 };
  return outlineMeasures(category, { category, unit: 'cm', sizes: { 보통: row } } as SizeTable, '보통', name)!;
}

/** 실측이 있으면 실측, 실측표가 아예 없는 옷이면 보통 치수. 다른 사이즈 실측만 있으면 null */
export function wearMeasures(category: GarmentCategory, table: SizeTable | null, size: string, name: string): OutlineMeasures | null {
  return hasMeasures(category, table, name) ? outlineMeasures(category, table, size, name) : standardMeasures(category, name);
}

/** 입힐 수 있는(총장이 있는) 사이즈가 하나라도 있는지 */
export function hasMeasures(category: GarmentCategory, table: SizeTable | null, name: string): boolean {
  return Object.keys(table?.sizes ?? {}).some((size) => outlineMeasures(category, table, size, name) !== null);
}
