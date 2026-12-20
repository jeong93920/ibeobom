// "정보 채우기"로 사용자가 보낸 값 검사 (#27)
//
// PUT /api/cart/:id/overrides 본문:
//   { overrides: CartItemOverrides, selectedSize?: string }
// overrides는 통째로 바꾼다 (페이지가 지금 입력된 값 전부를 보냄). 빈 문자열은 "안 채움"으로 본다.

import type { CartItemOverrides, OverrideMeasurement, Product } from '../../shared/types.ts';
import { cleanColor } from '../parser/import.ts';
import { sameSize } from '../../shared/effective-item.ts';

export class OverrideError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OverrideError';
  }
}

export interface OverrideRequest {
  overrides: CartItemOverrides;
  selectedSize?: string;
}

const CATEGORIES = ['top', 'bottom', 'outer'] as const;
const MAX_NAME = 100;
const MAX_SIZE = 20;
const MAX_MEASUREMENTS = 20;
const MAX_MEASUREMENT_NAME = 20;
const MAX_CM = 300;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function optionalText(v: unknown, label: string, max: number): string | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string') throw new OverrideError(`${label} 형식이 올바르지 않아요.`);
  const t = v.trim();
  if (t.length > max) throw new OverrideError(`${label}은(는) ${max}자까지 입력할 수 있어요.`);
  return t || undefined;
}

function parseMeasurements(v: unknown): OverrideMeasurement[] | undefined {
  if (v === undefined || v === null) return undefined;
  if (!Array.isArray(v)) throw new OverrideError('실측 형식이 올바르지 않아요.');
  if (v.length > MAX_MEASUREMENTS) throw new OverrideError(`실측은 ${MAX_MEASUREMENTS}개까지 입력할 수 있어요.`);
  const out: OverrideMeasurement[] = [];
  const seen = new Set<string>();
  for (const m of v) {
    if (!isObject(m)) throw new OverrideError('실측 형식이 올바르지 않아요.');
    const name = optionalText(m.name, '실측 항목 이름', MAX_MEASUREMENT_NAME);
    if (!name) throw new OverrideError('실측 항목 이름이 비어 있어요.');
    if (seen.has(name)) throw new OverrideError(`"${name}"이(가) 두 번 들어 있어요.`);
    seen.add(name);
    const value = m.value;
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > MAX_CM) {
      throw new OverrideError(`${name}은(는) 0보다 크고 ${MAX_CM}cm 이하인 숫자로 입력해 주세요.`);
    }
    const item: OverrideMeasurement = { name, value: Math.round(value * 10) / 10 };
    if (m.basis !== undefined) {
      if (m.basis !== 'flat' && m.basis !== 'circumference') throw new OverrideError('실측 기준 형식이 올바르지 않아요.');
      item.basis = m.basis;
    }
    out.push(item);
  }
  return out.length ? out : undefined;
}

/**
 * 본문을 검사해서 저장할 값으로 바꾼다. 문제가 있으면 OverrideError (화면에 그대로 보여 줄 한국어 문구)
 * currentSize: 지금 장바구니에 저장된 사이즈. 본문에 사이즈가 없을 때 실측이 어느 사이즈 것인지 정하는 데 쓴다
 */
export function parseOverrideRequest(
  body: unknown,
  product: Pick<Product, 'images' | 'options'>,
  currentSize = '',
): OverrideRequest {
  if (!isObject(body) || !isObject(body.overrides)) throw new OverrideError('요청 형식이 올바르지 않아요.');
  const raw = body.overrides;
  const known = new Set(['name', 'category', 'imageUrl', 'color', 'measurements']);
  const unknown = Object.keys(raw).filter((k) => !known.has(k));
  if (unknown.length) throw new OverrideError('요청 형식이 올바르지 않아요.');

  const overrides: CartItemOverrides = {};

  const name = optionalText(raw.name, '상품 이름', MAX_NAME);
  if (name) overrides.name = name;

  if (raw.category !== undefined && raw.category !== null && raw.category !== '') {
    if (!CATEGORIES.includes(raw.category as (typeof CATEGORIES)[number])) {
      throw new OverrideError('옷 종류는 상의, 하의, 아우터 중에서 골라 주세요.');
    }
    overrides.category = raw.category as CartItemOverrides['category'];
  }

  // 아무 주소나 받으면 피팅룸이 모르는 사이트의 이미지를 불러오게 된다. 상품 이미지 중에서만 (#59와 같은 이유)
  const imageUrl = optionalText(raw.imageUrl, '이미지', 2000);
  if (imageUrl) {
    if (!product.images.includes(imageUrl)) throw new OverrideError('상품 이미지 중에서 골라 주세요.');
    overrides.imageUrl = imageUrl;
  }

  const color = cleanColor(optionalText(raw.color, '색상', 40));
  if (color) overrides.color = color;

  const measurements = parseMeasurements(raw.measurements);
  if (measurements) overrides.measurements = measurements;

  const result: OverrideRequest = { overrides };
  const size = optionalText(body.selectedSize, '사이즈', MAX_SIZE);
  if (size) {
    // 사이즈 목록이 있으면 그 안에서만 (목록에 있는 표기 그대로 저장), 없으면 직접 입력
    if (product.options.length) {
      const match = product.options.find((o) => sameSize(o, size));
      if (!match) throw new OverrideError('사이즈 목록에 있는 사이즈를 골라 주세요.');
      result.selectedSize = match;
    } else {
      result.selectedSize = size;
    }
  }
  // 실측은 이번에 저장되는 사이즈의 것으로 적어 둔다 (본문으로 받지 않고 서버가 정함)
  if (overrides.measurements) overrides.measurementsSize = result.selectedSize ?? currentSize.trim();
  return result;
}
