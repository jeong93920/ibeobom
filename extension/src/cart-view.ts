// 사이드 패널에 보여 줄 장바구니 한 줄 만들기 (#10)
// 서버 GET /api/cart 응답을 받아, 이름·이미지·사이즈는 웹사이트와 같은 계산(shared/effective-item)으로 정한다.
import { effectiveItem, FIX_LABELS } from '../../shared/effective-item.ts';
import type { CartItemOverrides, Product } from '../../shared/types.ts';

// GET /api/cart 응답의 한 항목 (web/src/app/api/cart/route.ts). 필요한 것만
export interface ApiCartItem {
  id: string;
  selected_size: string;
  overrides: CartItemOverrides | null;
  needs_fix: string[];
  product: {
    url: string;
    name: string;
    brand: string;
    price: number;
    images: string[] | null;
    category: string;
    size_table: Product['size_table'];
    info_status: 'pending' | 'ready';
  };
}

export interface PanelItem {
  id: string;
  name: string;
  brand: string;
  image: string | null;
  size: string;
  url: string;
  /** 비어 있는 정보 ("상품 이름, 실측"). 다 있으면 빈 글자 */
  missing: string;
}

const CATEGORIES: ReadonlyArray<Product['category']> = ['top', 'bottom', 'outer', 'other'];

export function toPanelItem(item: ApiCartItem): PanelItem {
  const p = item.product;
  const e = effectiveItem(
    { selected_size: item.selected_size ?? '', overrides: item.overrides ?? {} },
    {
      name: p.name,
      brand: p.brand,
      category: CATEGORIES.find((c) => c === p.category) ?? 'other',
      images: Array.isArray(p.images) ? p.images : [],
      size_table: p.size_table ?? null,
      info_status: p.info_status,
    },
  );
  return {
    id: item.id,
    name: e.name,
    brand: e.brand,
    image: e.image,
    size: e.selectedSize,
    url: p.url,
    missing: e.needsFix.map((f) => FIX_LABELS[f]).join(', '),
  };
}

/** 정보 채우기 페이지 주소. 저장하면 장바구니로 돌아간다 */
export function fixUrl(serverUrl: string, id: string): string {
  return `${serverUrl}/cart/${encodeURIComponent(id)}/fix?back=/cart`;
}
