// "정보 채우기" 실측 입력칸 (#27)
//
// 이름은 C의 normalizeSizeTable(#48)이 알아듣는 표준 이름과 같게 맞췄다.
// 이름에 "단면"이 붙은 항목은 단면(flat) 기준이라 사용자에게 따로 묻지 않는다.

import type { OverrideMeasurement } from './types.ts';

export type FixCategory = 'top' | 'bottom' | 'outer';

export interface MeasurementField {
  name: string;
  required: boolean;
  /** 입력칸 아래 보여 줄 도움말 */
  hint: string;
}

const TOP: MeasurementField[] = [
  { name: '총장', required: true, hint: '뒷목 아래부터 밑단까지' },
  { name: '어깨너비', required: false, hint: '어깨 끝에서 끝까지' },
  { name: '가슴단면', required: false, hint: '겨드랑이 아래 가로 길이' },
  { name: '소매길이', required: false, hint: '어깨 끝부터 소매 끝까지' },
];

const BOTTOM: MeasurementField[] = [
  { name: '총장', required: true, hint: '허리부터 밑단까지' },
  { name: '허리단면', required: false, hint: '허리 가로 길이' },
  { name: '엉덩이단면', required: false, hint: '엉덩이 가장 넓은 곳 가로 길이' },
  { name: '허벅지단면', required: false, hint: '가랑이 바로 아래 가로 길이' },
  { name: '밑위', required: false, hint: '허리부터 가랑이까지' },
  { name: '밑단단면', required: false, hint: '밑단 가로 길이' },
];

export const CATEGORY_LABELS: Record<FixCategory, string> = { top: '상의', bottom: '하의', outer: '아우터' };

export function measurementFields(category: FixCategory): MeasurementField[] {
  return category === 'bottom' ? BOTTOM : TOP;
}

/** 저장된 실측을 입력칸 값으로. 표준 이름이 아닌 항목은 버리지 않고 따로 돌려준다 */
export function toFieldValues(
  category: FixCategory,
  measurements: OverrideMeasurement[] | undefined,
): { values: Record<string, string>; others: OverrideMeasurement[] } {
  const names = new Set(measurementFields(category).map((f) => f.name));
  const values: Record<string, string> = {};
  const others: OverrideMeasurement[] = [];
  for (const m of measurements ?? []) {
    if (names.has(m.name)) values[m.name] = String(m.value);
    else others.push(m);
  }
  return { values, others };
}

/** 입력칸 값을 저장할 실측으로. 빈 칸은 뺀다. 숫자가 아니면 그대로 넘겨 서버 검사에서 걸리게 하지 않고 여기서 오류 */
export function fromFieldValues(
  category: FixCategory,
  values: Record<string, string>,
): { measurements: OverrideMeasurement[]; errors: Record<string, string> } {
  const measurements: OverrideMeasurement[] = [];
  const errors: Record<string, string> = {};
  for (const f of measurementFields(category)) {
    const raw = (values[f.name] ?? '').trim().replace(',', '.');
    if (!raw) {
      if (f.required) errors[f.name] = `${f.name}은(는) 꼭 입력해 주세요.`;
      continue;
    }
    const value = Number(raw);
    if (!Number.isFinite(value) || value <= 0 || value > 300) {
      errors[f.name] = '0보다 크고 300 이하인 숫자로 입력해 주세요.';
      continue;
    }
    const m: OverrideMeasurement = { name: f.name, value };
    if (f.name.endsWith('단면')) m.basis = 'flat';
    measurements.push(m);
  }
  return { measurements, errors };
}
