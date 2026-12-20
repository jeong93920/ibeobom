import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseReferenceGarmentRequest } from '../../../../server/size/reference-garments.ts';
import { measurementFields } from '../../../../shared/fix-fields.ts';
import { toInputs, toMeasurements } from './form.ts';

test('모든 입력칸을 채워 보내면 API 검사를 통과한다', () => {
  for (const category of ['top', 'bottom'] as const) {
    const fields = measurementFields(category);
    const values = Object.fromEntries(fields.map((f, i) => [f.name, String(30 + i)]));
    const { measurements, errors } = toMeasurements(category, values);
    assert.deepEqual(errors, {});
    assert.equal(Object.keys(measurements).length, fields.length);
    assert.deepEqual(parseReferenceGarmentRequest({ category, measurements }).measurements, measurements);
  }
});

test('저장한 값을 다시 열면 같은 값이 보인다', () => {
  const values = { 총장: '71', 가슴단면: '56.5' };
  const { measurements } = toMeasurements('top', values);
  assert.deepEqual(measurements, { length: 71, chest: 56.5 });
  assert.deepEqual(toInputs('top', measurements), values);
});

test('저장한 기준 옷이 없으면 빈 칸으로 시작한다', () => {
  assert.deepEqual(toInputs('bottom', undefined), {});
});

test('총장이 비었거나 숫자가 아니면 그 칸에 오류를 돌려준다', () => {
  const { errors } = toMeasurements('bottom', { 허리단면: '삼십' });
  assert.deepEqual(Object.keys(errors).sort(), ['총장', '허리단면'].sort());
});
