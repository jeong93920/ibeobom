// 장바구니(화면·API)가 쓰는 "실제로 쓸 값" 계산 (#18, #27)
//
// 계산 자체는 shared/effective-item.ts 하나만 쓴다. 정보 채우기(#27)·피팅룸과 기준이 달라지지 않게,
// 예전에 여기 복사해 두었던 계산은 지우고 공용 함수를 부른다.
// 여기서는 DB에서 읽은 값(jsonb라 모양을 믿을 수 없음)을 공용 함수가 받는 모양으로 맞추는 일만 한다.
import {
  effectiveItem as sharedEffectiveItem,
  type EffectiveItem,
} from '../../../../shared/effective-item.ts';
import type { CartItemOverrides, Product } from '../../../../shared/types.ts';
import type { RawSizeTable } from '../../../../server/parser/types.ts';

export { FIX_LABELS, sameSize, type FixField } from '../../../../shared/effective-item.ts';
export type { RawSizeTable } from '../../../../server/parser/types.ts';
export type CartOverrides = CartItemOverrides;
export type EffectiveItemResult = EffectiveItem;

const CATEGORIES: ReadonlyArray<Product['category']> = ['top', 'bottom', 'outer', 'other'];

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export function normalizeOverrides(raw: unknown): CartOverrides {
  return isObject(raw) ? (raw as CartOverrides) : {};
}

/** 줄 목록이 없는 표는 없는 것으로 본다 */
export function normalizeSizeTable(raw: unknown): RawSizeTable | null {
  if (!isObject(raw) || !Array.isArray(raw.rows)) return null;
  const rows = raw.rows.filter(
    (r): r is RawSizeTable['rows'][number] =>
      isObject(r) && typeof r.size === 'string' && Array.isArray(r.measurements),
  );
  return { unit: 'cm', rows };
}

interface ItemInput {
  selected_size: string;
  overrides?: unknown;
}

interface ProductInput {
  name: string;
  brand: string;
  category: string;
  images: string[];
  size_table: unknown;
  info_status: 'pending' | 'ready';
}

export function effectiveItem(item: ItemInput, product: ProductInput): EffectiveItemResult {
  const category = CATEGORIES.find((c) => c === product.category) ?? 'other';
  return sharedEffectiveItem(
    { selected_size: item.selected_size ?? '', overrides: normalizeOverrides(item.overrides) },
    {
      name: product.name,
      brand: product.brand,
      category,
      images: Array.isArray(product.images) ? product.images : [],
      size_table: normalizeSizeTable(product.size_table),
      info_status: product.info_status,
    },
  );
}
