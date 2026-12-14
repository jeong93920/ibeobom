// 쇼핑몰 장바구니 화면에서 읽은 줄을 다루는 공통 규칙 (#25)
// 화면 읽기는 musinsa-cart.ts, cm29-cart.ts가 하고, 여기는 화면 없이 테스트할 수 있는 것만 둔다.
import type { ShopType } from '../../../server/parser/types.ts';
import { sameSize } from '../../../shared/effective-item.ts';

// 장바구니 한 줄
export interface CartRow {
  shop: ShopType;
  productId: string;
  // 쇼핑몰이 보여 주는 옵션 글자 그대로 (예: "M", "[컬러]DFGY [사이즈]M")
  optionText: string;
  // 겹친 줄을 지울 때 쓰는 값 (무신사: 상품 번호|옵션, 29CM: 장바구니 줄 번호)
  key: string;
}

// 한 번에 가져오는 최대 개수. 상품 페이지를 하나씩 열기 때문에 너무 많으면 오래 걸리고 쇼핑몰이 막을 수 있다.
export const MAX_CART_IMPORT = 20;

const SIZE_LABEL = /^(사이즈|size)$/i;

// 옵션 글자에서 사이즈일 수 있는 값들을 꺼낸다.
// 29CM: "[컬러]DFGY [사이즈]M" → [사이즈]가 있으면 그 값만
// 무신사: "BLACK / M", "M / 1개" → / 로 나누고 수량은 뺀다
export function optionCandidates(text: string): string[] {
  const labeled = [...text.matchAll(/\[([^\]]+)\]\s*([^[]*)/g)].map((m) => ({
    label: m[1].trim(),
    value: m[2].trim(),
  }));
  if (labeled.length > 0) {
    const size = labeled.find((o) => SIZE_LABEL.test(o.label));
    return (size ? [size.value] : labeled.map((o) => o.value)).filter(Boolean);
  }
  return text
    .split('/')
    .map((s) => s.trim())
    .filter((s) => s && !/^\d+\s*개$/.test(s));
}

// 후보 중 상품 페이지 사이즈 목록에 있는 값을 고른다. 못 고르면 '' (사이즈 없이 담고 "정보 채우기"로).
export function pickSize(candidates: string[], sizes: string[]): string {
  if (sizes.length > 0) {
    for (const c of candidates) {
      const hit = sizes.find((s) => sameSize(s, c));
      if (hit) return hit;
    }
    return '';
  }
  return candidates.length === 1 ? candidates[0] : '';
}

// 상품 번호가 이상한 줄과 겹친 줄을 지우고, 최대 개수까지만 남긴다.
export function uniqueRows(rows: CartRow[]): CartRow[] {
  const seen = new Set<string>();
  const out: CartRow[] = [];
  for (const r of rows) {
    if (!/^\d+$/.test(r.productId) || seen.has(r.key)) continue;
    seen.add(r.key);
    out.push(r);
  }
  return out.slice(0, MAX_CART_IMPORT);
}

// 29CM "전체선택 (1/3)"에서 장바구니 전체 수(3)를 꺼낸다.
export function totalFromSelectAll(text: string): number | null {
  const m = text.match(/전체\s*선택\s*\(\s*\d+\s*\/\s*(\d+)\s*\)/);
  return m ? Number(m[1]) : null;
}
