// 내 옷장 (#23): 화면과 서버가 같이 쓰는 규칙. 설계는 docs/design/23-closet.md

export type ClosetCategory = 'top' | 'bottom' | 'outer';

export const CLOSET_BUCKET = 'closet-images';
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;

export const CATEGORY_LABELS: Record<ClosetCategory, string> = {
  top: '상의',
  bottom: '하의',
  outer: '아우터',
};

const MAX_CM = 300;

type Field = { key: string; label: string };

const TOP_FIELDS: Field[] = [
  { key: 'length', label: '총장' },
  { key: 'shoulder', label: '어깨너비' },
  { key: 'chest', label: '가슴단면' },
  { key: 'sleeve', label: '소매길이' },
];

// 항목 이름은 shared/size-types.ts와 같다
export const MEASUREMENT_FIELDS: Record<ClosetCategory, Field[]> = {
  top: TOP_FIELDS,
  outer: TOP_FIELDS,
  bottom: [
    { key: 'length', label: '총장' },
    { key: 'waist', label: '허리단면' },
    { key: 'hip', label: '엉덩이단면' },
    { key: 'thigh', label: '허벅지단면' },
    { key: 'rise', label: '밑위' },
    { key: 'hem', label: '밑단단면' },
  ],
};

export class ClosetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ClosetError';
  }
}

export interface Clothes {
  category: ClosetCategory;
  measurements: Record<string, number> | null;
}

function parseMeasurements(
  category: ClosetCategory,
  raw: unknown,
): Record<string, number> | null {
  if (raw === null || raw === undefined || raw === '') return null;

  let value: unknown;
  try {
    value = JSON.parse(String(raw));
  } catch {
    throw new ClosetError('실측 형식이 올바르지 않습니다.');
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ClosetError('실측 형식이 올바르지 않습니다.');
  }

  const result: Record<string, number> = {};
  for (const [key, cm] of Object.entries(value)) {
    const field = MEASUREMENT_FIELDS[category].find((f) => f.key === key);
    if (!field) throw new ClosetError('옷 종류에 맞지 않는 실측 항목이 있습니다.');
    const rounded = typeof cm === 'number' ? Math.round(cm * 10) / 10 : NaN;
    if (!(rounded > 0 && rounded <= MAX_CM)) {
      throw new ClosetError(
        `${field.label}: 0보다 크고 ${MAX_CM}cm 이하인 숫자로 입력해 주세요.`,
      );
    }
    result[key] = rounded;
  }
  return Object.keys(result).length > 0 ? result : null;
}

export function parseClothes(category: unknown, measurements: unknown): Clothes {
  if (category !== 'top' && category !== 'bottom' && category !== 'outer') {
    throw new ClosetError('옷 종류를 골라 주세요.');
  }
  return { category, measurements: parseMeasurements(category, measurements) };
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

// 브라우저가 보낸 파일 종류(Content-Type)는 믿을 수 없어서 내용으로 확인한다.
export function isPng(bytes: Uint8Array): boolean {
  return PNG_SIGNATURE.every((byte, i) => bytes[i] === byte);
}

export function photoPath(userId: string, itemId: string): string {
  return `${userId}/${itemId}.png`;
}

// closet_items의 경로는 사용자가 직접 고칠 수 있는 값이다.
// 관리자 권한으로 링크를 만들거나 지우기 전에 반드시 확인한다.
export function isOwnPhoto(userId: string, path: string): boolean {
  const prefix = `${userId}/`;
  return (
    path.startsWith(prefix) && /^[\w-]+\.png$/.test(path.slice(prefix.length))
  );
}
