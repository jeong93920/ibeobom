// DB에서 읽은 장바구니·옷장 줄을 AI에게 보여 줄 옷 모양으로 바꾼다 (#30).
// 사용자가 고친 값과 실측표 계산은 웹사이트와 같은 함수를 쓴다.
import { buildComparisonTable } from '../../server/size/comparison-table.ts';
import { normalizeSizeTable } from '../../server/size/normalize.ts';
import type { RawSizeTable } from '../../server/parser/types.ts';
import { effectiveItem, sameSize } from '../../shared/effective-item.ts';
import type { SizeTable } from '../../shared/size-types.ts';
import type { CartItem, Product } from '../../shared/types.ts';

export type Category = Product['category'];
export type Measurements = Record<string, number>;

export interface Garment {
  id: string;
  source: 'cart' | 'closet';
  /** 사용자가 사진을 직접 올린 옷. AI 피팅에서는 본인이 눌러 동의해야 입힌다 */
  uploaded: boolean;
  name: string;
  brand: string | null;
  category: Category;
  size: string | null;
  price: number | null;
  shop: string | null;
  url: string | null;
  /** 모든 사이즈의 실측. 없으면 null */
  table: SizeTable | null;
  /** 고른 사이즈(직접 올린 옷은 그 옷)의 실측 */
  measurements: Measurements | null;
}

export interface ProductRow {
  shop: string;
  url: string;
  name: string;
  brand: string;
  price: number;
  category: string;
  images: unknown;
  size_table: unknown;
  info_status: Product['info_status'];
}

export interface CartRow {
  id: string;
  selected_size: string;
  overrides: unknown;
  product: ProductRow | null;
}

export interface UploadedRow {
  id: string;
  category: string;
  measurements: unknown;
}

const CATEGORIES: readonly Category[] = ['top', 'bottom', 'outer', 'other'];
const UPLOADED_NAME: Record<Category, string> = {
  top: '내 상의',
  bottom: '내 하의',
  outer: '내 아우터',
  other: '내 옷',
};

const toCategory = (raw: string): Category => CATEGORIES.find((c) => c === raw) ?? 'other';
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** 숫자인 실측만 남긴다 */
export function toMeasurements(raw: unknown): Measurements | null {
  if (!isObject(raw)) return null;
  const entries = Object.entries(raw).filter(
    (e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1]) && e[1] > 0,
  );
  return entries.length ? Object.fromEntries(entries) : null;
}

function toRawTable(raw: unknown): RawSizeTable | null {
  if (!isObject(raw) || !Array.isArray(raw.rows)) return null;
  const rows = raw.rows.filter(
    (r): r is RawSizeTable['rows'][number] =>
      isObject(r) && typeof r.size === 'string' && Array.isArray(r.measurements),
  );
  return rows.length ? { unit: 'cm', rows } : null;
}

function rowOf(table: SizeTable | null, size: string): Measurements | null {
  const found = Object.entries(table?.sizes ?? {}).find(([name]) => sameSize(name, size));
  return found ? toMeasurements(found[1]) : null;
}

/** 장바구니 줄 또는 "샀어요"로 옮긴 옷 */
export function fromCartRow(row: CartRow, source: Garment['source']): Garment | null {
  if (!row.product) return null;
  const item: Pick<CartItem, 'selected_size' | 'overrides'> = {
    selected_size: row.selected_size ?? '',
    overrides: isObject(row.overrides) ? row.overrides : {},
  };
  const product = {
    name: row.product.name,
    brand: row.product.brand,
    category: toCategory(row.product.category),
    images: Array.isArray(row.product.images) ? row.product.images : [],
    size_table: toRawTable(row.product.size_table),
    info_status: row.product.info_status,
  };
  const effective = effectiveItem(item, product);
  const { category, sizeTable } = buildComparisonTable(product, item);
  const normalized =
    category === 'other' || !sizeTable ? null : normalizeSizeTable({ ...sizeTable, category });
  const table = normalized?.success ? normalized.data : null;
  return {
    id: row.id,
    source,
    uploaded: false,
    name: effective.name,
    brand: effective.brand || null,
    category: effective.category,
    size: effective.selectedSize || null,
    price: source === 'cart' ? row.product.price : null,
    shop: row.product.shop,
    url: row.product.url,
    table,
    measurements: rowOf(table, effective.selectedSize),
  };
}

/** 사진을 직접 올린 옷장 옷 */
export function fromUploadedRow(row: UploadedRow): Garment {
  const category = toCategory(row.category);
  return {
    id: row.id,
    source: 'closet',
    uploaded: true,
    name: UPLOADED_NAME[category],
    brand: null,
    category,
    size: null,
    price: null,
    shop: null,
    url: null,
    table: null,
    measurements: toMeasurements(row.measurements),
  };
}
