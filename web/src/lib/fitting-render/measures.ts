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
