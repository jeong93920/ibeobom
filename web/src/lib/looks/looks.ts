export const LOOK_NAME_MAX_LENGTH = 50;
export const LOOK_ITEMS_MAX_COUNT = 10;

const UUID_REGEX = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export type LookItemSource = 'cart' | 'closet';

export interface LookItem {
  item_id: string;
  category: string;
  layer?: number;
  source?: LookItemSource;
  selected_size?: string;
}

export interface LookInput {
  name: string;
  items: LookItem[];
}

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

export function parseLookItems(
  raw: unknown,
): { items: LookItem[] } | { error: string } {
  if (!Array.isArray(raw) || raw.length === 0) {
    return { error: '코디에 포함할 옷을 1개 이상 선택해 주세요.' };
  }
  if (raw.length > LOOK_ITEMS_MAX_COUNT) {
    return {
      error: `코디에는 최대 ${LOOK_ITEMS_MAX_COUNT}개의 옷만 담을 수 있습니다.`,
    };
  }

  const items: LookItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') {
      return { error: '올바르지 않은 옷 항목 형식입니다.' };
    }
    const record = entry as Record<string, unknown>;
    const itemId =
      typeof record.item_id === 'string' ? record.item_id.trim() : '';
    const category =
      typeof record.category === 'string' ? record.category.trim() : '';

    if (!itemId || !category) {
      return { error: '옷 항목에 item_id와 category가 필요합니다.' };
    }

    const item: LookItem = { item_id: itemId, category };

    if (record.layer !== undefined) {
      if (typeof record.layer !== 'number' || !Number.isFinite(record.layer)) {
        return { error: 'layer 값은 숫자여야 합니다.' };
      }
      item.layer = record.layer;
    }

    if (record.source !== undefined) {
      if (record.source !== 'cart' && record.source !== 'closet') {
        return { error: 'source 값은 cart 또는 closet이어야 합니다.' };
      }
      item.source = record.source;
    }

    if (record.selected_size !== undefined) {
      if (
        typeof record.selected_size !== 'string' ||
        !record.selected_size.trim()
      ) {
        return { error: 'selected_size 값은 비어 있을 수 없습니다.' };
      }
      item.selected_size = record.selected_size.trim();
    }

    items.push(item);
  }

  return { items };
}

export function validateLookName(
  raw: unknown,
): { name: string } | { error: string } {
  if (typeof raw !== 'string') {
    return { error: '코디 이름을 입력해 주세요.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { error: '코디 이름을 입력해 주세요.' };
  }
  if (trimmed.length > LOOK_NAME_MAX_LENGTH) {
    return {
      error: `코디 이름은 ${LOOK_NAME_MAX_LENGTH}자 이하로 입력해 주세요.`,
    };
  }
  return { name: trimmed };
}

export function validateLookInput(
  body: unknown,
): { data: LookInput } | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: '요청 본문이 올바르지 않습니다.' };
  }
  const record = body as Record<string, unknown>;

  const nameResult = validateLookName(record.name);
  if ('error' in nameResult) return nameResult;

  const itemsResult = parseLookItems(record.items);
  if ('error' in itemsResult) return itemsResult;

  return {
    data: {
      name: nameResult.name,
      items: itemsResult.items,
    },
  };
}