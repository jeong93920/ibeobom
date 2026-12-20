// 장바구니 항목에서 "실제로 쓸 값"을 고르는 함수 (#27)
//
// 사용자가 "정보 채우기"로 고친 값(cart_items.overrides)이 있으면 그걸, 없으면 상품 값을 쓴다.
// 장바구니 화면(D), 피팅룸(B), 사이즈 비교(C)가 각자 계산하면 어긋나기 쉬워서 여기 하나로 모은다.

import type { RawSizeTable } from '../server/parser/types.ts';
import type { CartItem, Product } from './types.ts';

export type FixField = 'name' | 'category' | 'image' | 'size' | 'measurements';

/** 화면에 그대로 보여 줄 수 있는 안내 문구 */
export const FIX_LABELS: Record<FixField, string> = {
  name: '상품 이름',
  category: '옷 종류',
  image: '입힐 이미지',
  size: '사이즈',
  measurements: '실측',
};

export interface EffectiveItem {
  name: string;
  brand: string;
  category: Product['category'];
  /** 입힐 이미지. 없으면 null */
  image: string | null;
  selectedSize: string;
  /** 고른 사이즈의 실측이 들어 있는 표. 없으면 null */
  sizeTable: RawSizeTable | null;
  /** 비어 있어서 사용자가 채워야 하는 것. 비어 있지 않으면 "정보 채우기" 링크를 보여 준다 */
  needsFix: FixField[];
}

type ItemInput = Pick<CartItem, 'selected_size' | 'overrides'>;
type ProductInput = Pick<Product, 'name' | 'brand' | 'category' | 'images' | 'size_table' | 'info_status'>;

// "2_Size", "SIZE 2", "2 사이즈" → "2". 남는 글자가 없으면 그대로 둔다
function sizeKey(size: string): string {
  const name = size.trim().toUpperCase();
  return name.replace(/^(SIZE|사이즈)[\s_-]*|[\s_-]*(SIZE|사이즈)$/g, '') || name;
}

/** 사이즈 이름 비교용. "m"과 " M ", 옵션 이름 "2_Size"와 실측표의 "2"는 같은 사이즈로 본다 */
export function sameSize(a: string, b: string): boolean {
  return sizeKey(a) === sizeKey(b);
}

export function effectiveItem(item: ItemInput, product: ProductInput): EffectiveItem {
  const o = item.overrides ?? {};
  const pending = product.info_status === 'pending';
  const needsFix: FixField[] = [];

  const ownName = o.name?.trim();
  const name = ownName || product.name;
  if (pending && !ownName) needsFix.push('name');

  const category = o.category ?? product.category;
  if (category === 'other') needsFix.push('category');

  // 고른 이미지가 지금 상품 이미지 목록에 없으면 (상품 정보가 바뀜) 무시한다
  const image = (o.imageUrl && product.images.includes(o.imageUrl) ? o.imageUrl : product.images[0]) ?? null;
  if (!image) needsFix.push('image');

  const selectedSize = item.selected_size?.trim() ?? '';
  if (!selectedSize) needsFix.push('size');

  // 직접 넣은 실측은 넣을 때 고른 사이즈와 지금 사이즈가 같을 때만 쓴다.
  // 사이즈만 바꾸면(장바구니에서 바꾸기 등) 이전 사이즈 실측이 따라가지 않고 쇼핑몰 실측표로 돌아간다
  const ownRows =
    o.measurements?.length && sameSize(o.measurementsSize ?? '', selectedSize) ? o.measurements : undefined;

  let sizeTable: RawSizeTable | null = null;
  if (ownRows) {
    sizeTable = { unit: 'cm', rows: [{ size: selectedSize || '내 사이즈', measurements: ownRows }] };
  } else if (product.size_table) {
    sizeTable = product.size_table;
  }
  const hasRow =
    ownRows ||
    (selectedSize && product.size_table?.rows.some((r) => sameSize(r.size, selectedSize) && r.measurements.length));
  if (!hasRow) needsFix.push('measurements');

  return { name, brand: product.brand, category, image, selectedSize, sizeTable, needsFix };
}

/** AI로 다시 입혀야 하는지. 입힐 사진이나 색상이 바뀌면 예전 그림을 쓸 수 없다 */
export function needsRedraw(
  item: ItemInput,
  nextOverrides: CartItem['overrides'],
  product: ProductInput,
): boolean {
  const next = effectiveItem({ ...item, overrides: nextOverrides }, product);
  return effectiveItem(item, product).image !== next.image || (item.overrides?.color ?? '') !== (nextOverrides?.color ?? '');
}
