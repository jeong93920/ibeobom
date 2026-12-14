import type { ReferenceGarment } from '../../shared/types.ts';

export class ReferenceGarmentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReferenceGarmentError';
  }
}

export type ReferenceGarmentRequest = Pick<
  ReferenceGarment,
  'category' | 'measurements' | 'source'
>;

const MAX_CM = 300;

const MEASUREMENT_LABELS: Record<string, string> = {
  length: '총장',
  shoulder: '어깨너비',
  chest: '가슴단면',
  sleeve: '소매길이',
  waist: '허리단면',
  hip: '엉덩이단면',
  thigh: '허벅지단면',
  rise: '밑위',
  hem: '밑단단면',
};

const ALLOWED_FIELDS = {
  top: ['length', 'shoulder', 'chest', 'sleeve'],
  bottom: ['length', 'waist', 'hip', 'thigh', 'rise', 'hem'],
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// 기준 옷 직접 등록 및 수정 요청 검증 (#15)
// 실측값은 cm 단위이며 너비 항목은 단면 기준이다.
export function parseReferenceGarmentRequest(body: unknown): ReferenceGarmentRequest {
  if (!isObject(body)) {
    throw new ReferenceGarmentError('요청 형식이 올바르지 않아요.');
  }

  const known = new Set(['category', 'measurements']);

  if (Object.keys(body).some((key) => !known.has(key))) {
    throw new ReferenceGarmentError('요청 형식이 올바르지 않아요.');
  }

  const { category, measurements } = body;

  if (category !== 'top' && category !== 'bottom') {
    throw new ReferenceGarmentError('옷 종류는 상의 또는 하의 중에서 골라 주세요.');
  }

  if (!isObject(measurements)) {
    throw new ReferenceGarmentError('실측 형식이 올바르지 않아요.');
  }

  const allowed = ALLOWED_FIELDS[category];
  const parsed: Record<string, number> = {};

  for (const [key, value] of Object.entries(measurements)) {
    if (!allowed.includes(key)) {
      const label = Object.hasOwn(MEASUREMENT_LABELS, key) ? MEASUREMENT_LABELS[key] : key;

      throw new ReferenceGarmentError(`옷 종류에 맞지 않는 실측 항목이에요: ${label}`);
    }

    const label = MEASUREMENT_LABELS[key];

    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > MAX_CM) {
      throw new ReferenceGarmentError(
        `${label}은(는) 0보다 크고 ${MAX_CM}cm 이하인 숫자로 입력해 주세요.`,
      );
    }

    const rounded = Math.round(value * 10) / 10;

    if (rounded <= 0) {
      throw new ReferenceGarmentError(`${label}은(는) 0.1cm 이상으로 입력해 주세요.`);
    }

    parsed[key] = rounded;
  }

  if (parsed.length === undefined) {
    throw new ReferenceGarmentError('총장은 꼭 입력해 주세요.');
  }

  return {
    category,
    measurements: parsed,
    source: 'manual',
  };
}
