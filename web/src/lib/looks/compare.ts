import type { LookItem, LookItemSource } from './looks';

export type CompareCategory = 'outer' | 'top' | 'bottom' | 'other';

export interface SelectableGarment {
  id: string;
  source: LookItemSource;
  category: CompareCategory;
  name: string;
  brand: string | null;
  price: number | null;
  imageUrl: string | null;
  defaultSize: string;
  availableSizes: string[];
}

export interface SlotGarment {
  garment: SelectableGarment;
  selectedSize: string;
}

export interface CompareSlot {
  id: string;
  label: string;
  items: SlotGarment[];
}

export interface SavedLook {
  id: string;
  user_id: string;
  name: string;
  items: LookItem[];
  created_at: string;
}

export const CATEGORY_ORDER: CompareCategory[] = [
  'outer',
  'top',
  'bottom',
  'other',
];

export const CATEGORY_LABEL: Record<CompareCategory, string> = {
  outer: '아우터',
  top: '상의',
  bottom: '하의',
  other: '기타',
};

export function normalizeCategory(raw: string | undefined | null): CompareCategory {
  if (raw === 'outer' || raw === 'top' || raw === 'bottom') return raw;
  return 'other';
}

function extractSizeOptions(
  options: unknown,
  sizeTable: unknown,
  selectedSize: string | null,
): string[] {
  const set = new Set<string>();

  if (Array.isArray(options)) {
    for (const opt of options) {
      if (typeof opt === 'string' && opt.trim()) set.add(opt.trim());
    }
  }

  if (sizeTable && typeof sizeTable === 'object') {
    const record = sizeTable as Record<string, unknown>;
    if (record.sizes && typeof record.sizes === 'object') {
      for (const key of Object.keys(record.sizes as Record<string, unknown>)) {
        if (key.trim()) set.add(key.trim());
      }
    }
    if (Array.isArray(record.rows)) {
      for (const row of record.rows) {
        if (row && typeof row === 'object') {
          const size = (row as Record<string, unknown>).size;
          if (typeof size === 'string' && size.trim()) set.add(size.trim());
        }
      }
    }
  }

  if (selectedSize && selectedSize.trim()) {
    set.add(selectedSize.trim());
  }

  return Array.from(set);
}

interface CartApiItem {
  id: string;
  selected_size: string;
  overrides?: {
    name?: string;
    category?: string;
    imageUrl?: string;
  };
  product: {
    name: string;
    brand: string;
    price: number;
    images: string[];
    category: string;
    options: string[];
    size_table: unknown;
  };
}

interface ClosetApiItem {
  id: string;
  source: 'purchased' | 'uploaded';
  category: string;
  name: string;
  brand: string | null;
  image_url: string | null;
  selected_size: string | null;
  size_table: unknown;
}

export function mapCartApiToGarments(items: CartApiItem[]): SelectableGarment[] {
  return items.map((item) => {
    const defaultSize = item.selected_size || '';
    const availableSizes = extractSizeOptions(
      item.product.options,
      item.product.size_table,
      defaultSize,
    );
    return {
      id: item.id,
      source: 'cart',
      category: normalizeCategory(item.overrides?.category ?? item.product.category),
      name: item.overrides?.name || item.product.name,
      brand: item.product.brand || null,
      price: Number.isFinite(Number(item.product.price))
        ? Number(item.product.price)
        : null,
      imageUrl: item.overrides?.imageUrl || item.product.images[0] || null,
      defaultSize,
      availableSizes,
    };
  });
}

export function mapClosetApiToGarments(
  items: ClosetApiItem[],
): SelectableGarment[] {
  return items.map((item) => {
    const defaultSize = item.selected_size || '';
    const availableSizes = extractSizeOptions(
      [],
      item.size_table,
      defaultSize,
    );
    return {
      id: item.id,
      source: 'closet',
      category: normalizeCategory(item.category),
      name: item.name,
      brand: item.brand,
      price: null,
      imageUrl: item.image_url,
      defaultSize,
      availableSizes,
    };
  });
}

export function toggleSlotGarment(
  items: SlotGarment[],
  garment: SelectableGarment,
): SlotGarment[] {
  const alreadyWorn = items.some(
    (entry) =>
      entry.garment.id === garment.id &&
      entry.garment.source === garment.source,
  );
  if (alreadyWorn) {
    return items.filter(
      (entry) =>
        !(
          entry.garment.id === garment.id &&
          entry.garment.source === garment.source
        ),
    );
  }

  // 같은 카테고리는 교체 (other는 여러 개 허용)
  const filtered =
    garment.category === 'other'
      ? items
      : items.filter((entry) => entry.garment.category !== garment.category);

  const next: SlotGarment[] = [
    ...filtered,
    { garment, selectedSize: garment.defaultSize },
  ];

  return next.sort(
    (a, b) =>
      CATEGORY_ORDER.indexOf(a.garment.category) -
      CATEGORY_ORDER.indexOf(b.garment.category),
  );
}

export function serializeSlotToLookItems(items: SlotGarment[]): LookItem[] {
  return items.map((entry, index) => ({
    item_id: entry.garment.id,
    category: entry.garment.category,
    layer: index,
    source: entry.garment.source,
    ...(entry.selectedSize ? { selected_size: entry.selectedSize } : {}),
  }));
}

export function hydrateLookItems(
  lookItems: LookItem[],
  allGarments: SelectableGarment[],
): { items: SlotGarment[]; missingCount: number } {
  const items: SlotGarment[] = [];
  let missingCount = 0;

  for (const lookItem of lookItems) {
    const matched = allGarments.find((g) => {
      if (lookItem.source) {
        return g.id === lookItem.item_id && g.source === lookItem.source;
      }
      return g.id === lookItem.item_id;
    });

    if (!matched) {
      missingCount += 1;
      continue;
    }

    items.push({
      garment: matched,
      selectedSize: lookItem.selected_size ?? matched.defaultSize,
    });
  }

  return {
    items: items.sort(
      (a, b) =>
        CATEGORY_ORDER.indexOf(a.garment.category) -
        CATEGORY_ORDER.indexOf(b.garment.category),
    ),
    missingCount,
  };
}