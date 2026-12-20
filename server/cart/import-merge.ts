import type { ImportSource } from '../parser/import.ts';
import { sameSize } from '../../shared/effective-item.ts';
import type { CartItemOverrides } from '../../shared/types.ts';

// 담기(POST /api/products/import)에서 이미 있는 상품·장바구니 항목과 새로 읽은 정보를 합치는 규칙.

type Status = 'ready' | 'pending';

/**
 * 이미 저장된 상품 정보를 그대로 둘지 정한다. true면 새로 읽은 정보로 덮어쓰지 않는다.
 *
 * - "정보 대기 중"(링크만 받음)으로 정보가 있는 상품을 덮어쓰지 않는다.
 * - 서버가 29CM 페이지를 읽은 정보(server_fetch)는 확장 프로그램이 화면에서 읽은 정보보다 적다
 *   (사이즈 목록, 실측표가 빠질 때가 많음). 이미 정보가 있으면 덮어쓰지 않는다. (#26에서 발견)
 * - 확장 프로그램이 화면에서 읽은 정보(page)는 가장 최신이라 항상 덮어쓴다.
 */
export function keepExistingProduct(
  existing: { info_status: Status } | null,
  incoming: { info_status: Status },
  source: ImportSource,
): boolean {
  if (!existing) return false;
  if (incoming.info_status === 'pending') return true;
  if (source === 'page') return false;
  return existing.info_status === 'ready';
}

/**
 * 저장된 정보를 그대로 둘 때도 사진은 더 읽었으면 늘린다. 늘릴 것이 없으면 null
 * 저장된 사진이 모두 들어 있을 때만 바꾼다. 사용자가 골라 둔 사진(overrides.imageUrl)이 사라지면 안 된다.
 */
export function moreImages(saved: string[] | null | undefined, incoming: string[]): string[] | null {
  const now = saved ?? [];
  if (incoming.length <= now.length || !now.every((src) => incoming.includes(src))) return null;
  return [...now, ...incoming.filter((src) => !now.includes(src))];
}

interface ProductParts {
  size_table: unknown;
  options: string[];
}

/**
 * 새로 읽은 정보에 실측표나 사이즈 목록이 비어 있으면 저장돼 있던 값을 남긴다.
 * 상품은 모든 사용자가 같이 쓰고, 쇼핑몰 화면이 다 그려지기 전에 담으면 실측표를 못 읽을 때가 있다.
 */
export function keepSizeInfo<T extends ProductParts>(incoming: T, existing: Partial<ProductParts> | null): T {
  return {
    ...incoming,
    size_table: incoming.size_table ?? existing?.size_table ?? null,
    options: incoming.options.length > 0 ? incoming.options : (existing?.options ?? []),
  };
}

/**
 * 담을 때 읽은 색상을 장바구니 항목에 적어 둔다. 바뀐 것이 없으면 null
 * 색상을 안 골랐으면 전에 고른 색상을 그대로 둔다.
 */
export function withColors(
  overrides: CartItemOverrides | null | undefined,
  colors: string[] | undefined,
  color: string | undefined,
): CartItemOverrides | null {
  const now = overrides ?? {};
  const next = { ...now, ...(colors?.length ? { colors } : {}), ...(color ? { color } : {}) };
  const same = next.color === now.color && JSON.stringify(next.colors) === JSON.stringify(now.colors);
  return same ? null : next;
}

/** 같은 사이즈라도 다른 색상으로 담긴 항목은 다른 옷이다 */
export function sameColorRows<T extends { overrides?: CartItemOverrides | null }>(rows: T[], color: string | undefined): T[] {
  return color ? rows.filter((r) => !r.overrides?.color || r.overrides.color === color) : rows;
}

interface CartRow {
  id: string;
  selected_size: string;
  created_at: string;
}

/**
 * 장바구니에 이미 있는 항목 중 이번 담기와 같은 것을 고른다. 없으면 null (새로 넣음).
 *
 * - 같은 사이즈가 있으면 그것 ("m"과 "M"은 같은 사이즈)
 * - 사이즈 없이 담으면(모바일 링크) 같은 상품의 가장 최근 항목. 사이즈 빈 항목이 하나 더 생기지 않게 한다.
 */
export function findSameCartItem<T extends CartRow>(rows: T[], selectedSize: string): T | null {
  const exact = rows.find((r) => sameSize(r.selected_size ?? '', selectedSize));
  if (exact) return exact;
  if (selectedSize.trim() !== '') return null;
  return [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null;
}

/**
 * 사이즈를 골라 담았는데 같은 상품이 사이즈 없이 담겨 있으면, 새로 넣지 않고 그 항목의 사이즈를 채운다.
 * 사이즈를 못 읽어 빈 채로 담긴 뒤 다시 담으면 같은 옷이 두 줄이 되던 문제 (12/18 29CM 리허설)
 */
/**
 * 사이즈 없이 담긴 항목의 사이즈를 채울 때 바꿀 값.
 * 그 사이 직접 넣은 실측은 "사이즈 없음"에 묶여 있어서, 채우는 사이즈에 같이 묶어야 계속 보인다.
 */
export function fillSizeChange(
  overrides: CartItemOverrides | null | undefined,
  size: string,
): { selected_size: string; overrides?: CartItemOverrides } {
  if (!overrides?.measurements?.length || (overrides.measurementsSize ?? '').trim() !== '') return { selected_size: size };
  return { selected_size: size, overrides: { ...overrides, measurementsSize: size } };
}

export function findSizelessCartItem<T extends CartRow>(rows: T[], selectedSize: string): T | null {
  if (selectedSize.trim() === '') return null;
  return (
    [...rows]
      .filter((r) => (r.selected_size ?? '').trim() === '')
      .sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null
  );
}
