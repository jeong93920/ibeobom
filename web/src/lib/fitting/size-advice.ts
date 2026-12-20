// 코디 보드 카드의 "내 기준 옷과 비교" (#15, #16). 계산은 server/size/compare.ts(C)를 그대로 쓴다.
import { compareSizes } from '../../../../server/size/compare.ts';
import type { RoomItem } from './room-items.ts';

export type References = Partial<Record<'top' | 'bottom', Record<string, number>>>;

export type SizeAdvice =
  /** 비교할 기준 옷을 아직 등록하지 않음 */
  | { state: 'needReference'; kind: 'top' | 'bottom' }
  /** 가슴(하의는 허리)을 비교할 수 없어 추천하지 않음 */
  | { state: 'lacking'; field: '가슴단면' | '허리단면'; diff: string | null }
  | { state: 'ok'; sizes: string[]; diff: string | null; outer: boolean };

/** 지금 고른 사이즈를 내 기준 옷과 비교한다. 실측표가 없는 옷과 옷장 옷은 null */
export function sizeAdvice(
  item: Pick<RoomItem, 'source' | 'sizeTable'>,
  size: string,
  references: References,
): SizeAdvice | null {
  const table = item.sizeTable;
  if (item.source !== 'cart' || !table || Object.keys(table.sizes).length === 0) return null;
  const kind = table.category === 'bottom' ? 'bottom' : 'top';
  const measurements = references[kind];
  if (!measurements) return { state: 'needReference', kind };

  const result = compareSizes(table, { category: kind, measurements });
  const differences = result.comparisons.find((c) => c.size === size)?.differences ?? [];
  const parts = differences.map(({ label, differenceCm: d }) =>
    d === 0 ? `${label} 같음` : `${label} ${d > 0 ? '+' : '−'}${Math.abs(Math.round(d * 10) / 10)}cm`,
  );
  const diff = parts.length ? parts.join(' · ') : null;
  if (result.recommendedSizes.length === 0) {
    return { state: 'lacking', field: kind === 'bottom' ? '허리단면' : '가슴단면', diff };
  }
  return { state: 'ok', sizes: result.recommendedSizes, diff, outer: table.category === 'outer' };
}
