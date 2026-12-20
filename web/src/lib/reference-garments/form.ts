// 기준 옷 입력칸 (#15)
//
// 입력칸 이름과 도움말, 숫자 검사는 "정보 채우기"(#27)와 같은 것을 쓴다.
// 저장할 때만 기준 옷 API가 쓰는 영문 키로 바꾼다.

import { fromFieldValues, measurementFields } from '../../../../shared/fix-fields.ts';

export type ReferenceCategory = 'top' | 'bottom';

const KEYS: Record<string, string> = {
  총장: 'length',
  어깨너비: 'shoulder',
  가슴단면: 'chest',
  소매길이: 'sleeve',
  허리단면: 'waist',
  엉덩이단면: 'hip',
  허벅지단면: 'thigh',
  밑위: 'rise',
  밑단단면: 'hem',
};

/** 저장된 실측을 입력칸 값으로 */
export function toInputs(
  category: ReferenceCategory,
  measurements: Record<string, number> | undefined,
): Record<string, string> {
  const values: Record<string, string> = {};
  for (const field of measurementFields(category)) {
    const value = measurements?.[KEYS[field.name]];
    if (value !== undefined) values[field.name] = String(value);
  }
  return values;
}

/** 입력칸 값을 저장할 실측으로. 빈 칸은 뺀다 */
export function toMeasurements(
  category: ReferenceCategory,
  values: Record<string, string>,
): { measurements: Record<string, number>; errors: Record<string, string> } {
  const { measurements, errors } = fromFieldValues(category, values);
  return {
    measurements: Object.fromEntries(measurements.map((m) => [KEYS[m.name], m.value])),
    errors,
  };
}
