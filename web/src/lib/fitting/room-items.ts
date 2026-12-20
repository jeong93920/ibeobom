// 피팅룸 화면(#19)이 쓰는 옷 목록. 장바구니 옷과 내 옷장 옷을 같은 모양으로 맞춘다.
// 크기와 위치 계산은 fitting/(B)과 server/size/(C)의 함수가 한다.
import { toggleWear, type FittingItem } from '../../../../fitting/src/index.ts';
import { normalizeSizeTable } from '../../../../server/size/normalize.ts';
import { sameSize } from '../../../../shared/effective-item.ts';
import type { GarmentCategory, SizeTable } from '../../../../shared/size-types.ts';
import type { CartItemOverrides } from '../../../../shared/types.ts';
import { effectiveItem, type RawSizeTable } from '../cart/effective.ts';

export interface RoomItem {
  id: string;
  /** 장바구니 옷의 상품 id. 옷장 옷이면 null */
  productId: string | null;
  source: 'cart' | 'closet';
  name: string;
  brand: string;
  /** 장바구니 옷의 가격(원). 내 옷장 옷이거나 모르면 null */
  price: number | null;
  /** 옷 종류를 모르면 null. 정보를 채워야 입힐 수 있다 */
  category: GarmentCategory | null;
  images: string[];
  /** 사용자가 고른 사진. 있으면 자동으로 고르지 않고 이 사진을 쓴다 */
  pickedImage: string | null;
  /** 내 옷장에 올린 사진처럼 배경이 이미 지워진 이미지 */
  isCutout: boolean;
  sizeTable: SizeTable | null;
  /** 담아 둔 사이즈. 실측표에 있으면 실측표의 표기 */
  savedSize: string;
  /** 쇼핑몰 실측 대신 사용자가 직접 넣은 실측을 쓰는 사이즈. 없으면 null */
  ownSize: string | null;
  overrides: CartItemOverrides;
}

/** GET /api/cart 응답의 항목 중 쓰는 값 */
export interface CartEntry {
  id: string;
  product_id?: string;
  selected_size: string;
  overrides: CartItemOverrides;
  product: {
    name: string;
    brand: string;
    price?: number | null;
    category: string;
    images: string[];
    size_table: RawSizeTable | null;
    info_status: 'pending' | 'ready';
  };
}

/** GET /api/closet 응답의 항목 중 쓰는 값 (docs/design/23-closet.md) */
export interface ClosetEntry {
  id: string;
  source: 'purchased' | 'uploaded';
  category: string;
  name: string;
  brand: string | null;
  image_url: string | null;
  selected_size: string | null;
  size_table: RawSizeTable | null;
  measurements: Record<string, number> | null;
}

const MY_SIZE = '내 옷';

function toCategory(value: string): GarmentCategory | null {
  return value === 'top' || value === 'bottom' || value === 'outer' ? value : null;
}

/** 실측표를 공통 형식으로. 한 줄이 잘못돼도 나머지 사이즈는 쓴다 */
export function toSizeTable(category: GarmentCategory | null, raw: RawSizeTable | null): SizeTable | null {
  if (!category || !raw) return null;
  const whole = normalizeSizeTable({ ...raw, category });
  if (whole.success) return whole.data;
  const rows = raw.rows.filter((row) => normalizeSizeTable({ unit: raw.unit, rows: [row], category }).success);
  const rest = normalizeSizeTable({ unit: raw.unit, rows, category });
  return rest.success ? rest.data : null;
}

export const sizesOf = (table: SizeTable | null): string[] => (table ? Object.keys(table.sizes) : []);

function matchSize(table: SizeTable | null, size: string): string {
  const sizes = sizesOf(table);
  if (!size) return sizes[0] ?? '';
  return sizes.find((s) => sameSize(s, size)) ?? size;
}

/** 직접 넣은 실측은 그 사이즈 줄에만 쓰고, 다른 사이즈는 쇼핑몰 실측표를 그대로 둔다 */
function mergeOwnRow(effective: RawSizeTable | null, shop: RawSizeTable | null): RawSizeTable | null {
  if (!effective || !shop || effective === shop) return effective;
  const own = effective.rows[0];
  // 실측표가 빈 채로 담긴 옷(rows: [])이 있어도 피팅룸 전체가 멈추지 않게
  if (!own) return shop;
  if (!shop.rows.some((row) => sameSize(row.size, own.size))) return { ...shop, rows: [own, ...shop.rows] };
  return { ...shop, rows: shop.rows.map((row) => (sameSize(row.size, own.size) ? own : row)) };
}

export function fromCart(entry: CartEntry): RoomItem {
  const { product, overrides } = entry;
  const e = effectiveItem({ selected_size: entry.selected_size, overrides }, product);
  const category = toCategory(e.category);
  const sizeTable = toSizeTable(category, mergeOwnRow(e.sizeTable, product.size_table));
  const picked = overrides.imageUrl;
  const savedSize = matchSize(sizeTable, e.selectedSize);
  // 직접 넣은 실측은 넣을 때의 사이즈와 지금 사이즈가 같을 때만 쓴다 (effectiveItem과 같은 기준)
  const usesOwn = Boolean(overrides.measurements?.length) && sameSize(overrides.measurementsSize ?? '', e.selectedSize);
  return {
    id: entry.id,
    productId: entry.product_id ?? null,
    source: 'cart',
    name: e.name,
    brand: e.brand,
    price: product.price == null ? null : Number(product.price) || 0,
    category,
    images: product.images,
    pickedImage: picked && product.images.includes(picked) ? picked : null,
    isCutout: false,
    sizeTable,
    savedSize,
    ownSize: usesOwn ? savedSize : null,
    overrides,
  };
}

export function fromCloset(entry: ClosetEntry): RoomItem {
  const category = toCategory(entry.category);
  const uploaded = entry.source === 'uploaded';
  const own = entry.measurements;
  const sizeTable = uploaded
    ? category && own?.length
      ? ({ category, unit: 'cm', sizes: { [MY_SIZE]: own } } as unknown as SizeTable)
      : null
    : toSizeTable(category, entry.size_table);
  return {
    id: entry.id,
    productId: null,
    source: 'closet',
    name: entry.name,
    brand: entry.brand ?? '',
    price: null,
    category,
    images: entry.image_url ? [entry.image_url] : [],
    pickedImage: null,
    isCutout: uploaded,
    sizeTable,
    savedSize: matchSize(sizeTable, uploaded ? MY_SIZE : (entry.selected_size ?? '')),
    ownSize: null,
    overrides: {},
  };
}

/**
 * AI 피팅에 넣을 내 옷장 옷. 장바구니에서 "샀어요"로 옮긴 옷만 쓴다.
 * 직접 올린 사진은 상품 사진과 저장하는 곳이 달라서 아직 AI로 입히지 못한다 (코디 보드에서는 쓸 수 있다)
 */
export const fromPurchased = (entries: ClosetEntry[]): RoomItem[] =>
  entries
    .filter((e) => e.source === 'purchased')
    .map(fromCloset)
    .filter((i) => i.category);

const wearable = (item: RoomItem): FittingItem[] =>
  item.category ? [{ id: item.id, category: item.category, selectedSize: '', image: { width: 1, height: 1 } }] : [];

/** 누르면 입히고 다시 누르면 벗긴다. 같은 종류는 바꿔 입힌다 (규칙은 fitting의 toggleWear) */
export function toggleWorn(items: RoomItem[], wornIds: string[], id: string): string[] {
  const target = items.filter((i) => i.id === id).flatMap(wearable)[0];
  if (!target) return wornIds;
  const worn = wornIds.flatMap((w) => items.filter((i) => i.id === w).flatMap(wearable));
  return toggleWear({ worn }, target).worn.map((w) => w.id);
}

/** 장바구니에서 고르고 온 옷(?items=) 중 종류마다 첫 번째 옷을 입힌다 */
export function initialWorn(items: RoomItem[], ids: string[]): string[] {
  const used = new Set<GarmentCategory>();
  return ids.filter((id) => {
    const category = items.find((i) => i.id === id)?.category;
    if (!category || used.has(category)) return false;
    used.add(category);
    return true;
  });
}

/**
 * AI 피팅을 열 때 입혀 둘 옷과 AI에 먼저 맡길 옷.
 * 고르고 온 옷(?items=)이 있으면 그 옷부터, 없으면 장바구니 순서대로 종류마다 한 벌씩 입힌다.
 * 내 옷장 옷은 지금 입혀 두거나 고르고 온 것만 먼저 맡긴다. 나머지는 누를 때 입힌다.
 * missing: 고르고 왔지만 목록에 없는 옷의 수 (옷장에 사진으로 올린 옷이거나 그사이 지운 옷)
 */
export function fittingStart(items: RoomItem[], ids: string[], autoCount: number) {
  const asked = [...new Set(ids.filter(Boolean))];
  const wearableIds = items.filter((i) => i.category).map((i) => i.id);
  const picked = asked.filter((id) => wearableIds.includes(id));
  const worn = initialWorn(items, picked.length ? picked : wearableIds);
  const cartIds = wearableIds.filter((id) => items.find((i) => i.id === id)?.source === 'cart');
  const auto = [...new Set([...worn, ...picked, ...cartIds])].slice(0, autoCount);
  return { worn, auto, missing: asked.filter((id) => !items.some((i) => i.id === id)).length };
}

const FIELD_LABELS: Record<string, string> = {
  length: '총장',
  shoulder: '어깨',
  chest: '가슴단면',
  sleeve: '소매',
  waist: '허리단면',
  hip: '엉덩이단면',
  thigh: '허벅지단면',
  rise: '밑위',
  hem: '밑단단면',
};
const MAIN_FIELDS: Record<GarmentCategory, string[]> = {
  top: ['length', 'shoulder', 'chest'],
  outer: ['length', 'shoulder', 'chest'],
  bottom: ['length', 'waist', 'thigh'],
};

const round = (v: number) => Math.round(v * 10) / 10;
const rowOf = (table: SizeTable | null, size: string) =>
  table?.sizes[size] as Record<string, number | undefined> | undefined;

/** "총장 72cm · 어깨 50cm · 가슴단면 58cm". 실측이 없으면 null */
export function measureText(table: SizeTable | null, size: string): string | null {
  const row = rowOf(table, size);
  if (!table || !row) return null;
  return MAIN_FIELDS[table.category]
    .flatMap((key) => (row[key] ? [`${FIELD_LABELS[key]} ${round(row[key])}cm`] : []))
    .join(' · ');
}

/** 담아 둔 사이즈와 다른 사이즈를 입혔을 때 "M보다 총장 +2cm, 가슴단면 +2.5cm" */
export function sizeDiffText(
  { sizeTable: table, savedSize: saved, ownSize }: Pick<RoomItem, 'sizeTable' | 'savedSize' | 'ownSize'>,
  size: string,
): string | null {
  if (!table || saved === size) return null;
  const from = rowOf(table, saved);
  const to = rowOf(table, size);
  if (!from || !to) return null;
  const parts = MAIN_FIELDS[table.category].flatMap((key) => {
    const a = from[key];
    const b = to[key];
    if (!a || !b) return [];
    const diff = round(b - a);
    return diff === 0 ? [] : [`${FIELD_LABELS[key]} ${diff > 0 ? '+' : '−'}${Math.abs(diff)}cm`];
  });
  // 직접 넣은 값과 쇼핑몰 값을 비교하면 큰 사이즈가 더 작게 나올 수도 있어서 무엇과 비교했는지 밝힌다
  const base = ownSize === saved ? `직접 넣은 ${saved} 실측` : `${saved} 사이즈`;
  return parts.length ? `${base}보다 ${parts.join(', ')}` : `${base}와 크기가 같아요`;
}

/**
 * 고른 사진을 장바구니에 저장할 때 보낼 값 (PUT /api/cart/:id/overrides).
 * 저장하면 서버가 직접 넣은 실측을 지금 사이즈 것으로 다시 적는다. 다른 사이즈의 실측이
 * 들어 있으면 값이 틀어지므로 그때는 null(저장하지 않음)을 돌려준다.
 */
export function photoOverrides(item: RoomItem, cartSize: string, imageUrl: string): CartItemOverrides | null {
  const { name, category, measurements, measurementsSize } = item.overrides;
  if (measurements?.length && !sameSize(measurementsSize ?? '', cartSize)) return null;
  return { name, category, measurements, imageUrl };
}
