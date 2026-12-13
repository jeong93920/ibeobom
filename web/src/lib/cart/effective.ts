export type FixField = 'name' | 'category' | 'image' | 'size' | 'measurements';

export const FIX_LABELS: Record<FixField, string> = {
  name: '상품 이름',
  category: '옷 종류',
  image: '입힐 이미지',
  size: '사이즈',
  measurements: '실측',
};

export interface CartOverrides {
  name?: string;
  category?: string;
  imageUrl?: string;
  measurements?: unknown[];
}

export interface RawSizeTableRow {
  size: string;
  measurements: unknown[];
}

export interface RawSizeTable {
  unit?: string;
  rows?: RawSizeTableRow[];
}

export interface EffectiveItemResult {
  name: string;
  brand: string;
  category: string;
  image: string | null;
  selectedSize: string;
  sizeTable: RawSizeTable | null;
  needsFix: FixField[];
}

interface ItemInput {
  selected_size: string;
  overrides?: CartOverrides | null;
}

interface ProductInput {
  name: string;
  brand: string;
  category: string;
  images: string[];
  size_table: RawSizeTable | null;
  info_status: 'pending' | 'ready';
}

export function sameSize(a: string, b: string): boolean {
  return a.trim().toUpperCase() === b.trim().toUpperCase();
}

export function normalizeOverrides(raw: unknown): CartOverrides {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  return raw as CartOverrides;
}

export function normalizeSizeTable(raw: unknown): RawSizeTable | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  return raw as RawSizeTable;
}

export function effectiveItem(
  item: ItemInput,
  product: ProductInput
): EffectiveItemResult {
  const o = item.overrides ?? {};
  const pending = product.info_status === 'pending';
  const needsFix: FixField[] = [];

  const ownName = o.name?.trim();
  const name = ownName || product.name;
  if (pending && !ownName) needsFix.push('name');

  const category = o.category ?? product.category;
  if (category === 'other') needsFix.push('category');

  const image =
    (o.imageUrl && product.images.includes(o.imageUrl)
      ? o.imageUrl
      : product.images[0]) ?? null;
  if (!image) needsFix.push('image');

  const selectedSize = item.selected_size?.trim() ?? '';
  if (!selectedSize) needsFix.push('size');

  let sizeTable: RawSizeTable | null = null;
  if (Array.isArray(o.measurements) && o.measurements.length > 0) {
    sizeTable = {
      unit: 'cm',
      rows: [
        {
          size: selectedSize || '내 사이즈',
          measurements: o.measurements,
        },
      ],
    };
  } else if (product.size_table) {
    sizeTable = product.size_table;
  }

  const rows = Array.isArray(product.size_table?.rows)
    ? product.size_table.rows
    : [];
  const hasRow = Boolean(
    (Array.isArray(o.measurements) && o.measurements.length > 0) ||
      (selectedSize &&
        rows.some(
          (r) =>
            typeof r?.size === 'string' &&
            sameSize(r.size, selectedSize) &&
            Array.isArray(r.measurements) &&
            r.measurements.length > 0
        ))
  );
  if (!hasRow) needsFix.push('measurements');

  return {
    name,
    brand: product.brand,
    category,
    image,
    selectedSize,
    sizeTable,
    needsFix,
  };
}