import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromFieldValues, measurementFields, toFieldValues } from './fix-fields.ts';

test('종류별 입력칸, 총장만 필수', () => {
  assert.deepEqual(measurementFields('top').map((f) => f.name), ['총장', '어깨너비', '가슴단면', '소매길이']);
  assert.deepEqual(measurementFields('outer'), measurementFields('top'));
  assert.equal(measurementFields('bottom').length, 6);
  for (const c of ['top', 'bottom'] as const) {
    assert.deepEqual(measurementFields(c).filter((f) => f.required).map((f) => f.name), ['총장']);
  }
});

test('입력값을 실측으로 바꾸고 단면 항목에는 flat 기준을 붙인다', () => {
  const r = fromFieldValues('bottom', { 총장: '105', 허리단면: '40,5', 밑위: ' ', 허벅지단면: '' });
  assert.deepEqual(r.errors, {});
  assert.deepEqual(r.measurements, [
    { name: '총장', value: 105 },
    { name: '허리단면', value: 40.5, basis: 'flat' },
  ]);
});

test('총장이 비었거나 숫자가 아니면 오류', () => {
  const r = fromFieldValues('top', { 어깨너비: 'abc', 가슴단면: '0' });
  assert.deepEqual(Object.keys(r.errors), ['총장', '어깨너비', '가슴단면']);
});

test('저장된 값을 입력칸으로 되돌리고 모르는 항목은 따로 둔다', () => {
  const r = toFieldValues('top', [
    { name: '총장', value: 70 },
    { name: '가슴단면', value: 55, basis: 'flat' },
    { name: '밑단단면', value: 30 },
  ]);
  assert.deepEqual(r.values, { 총장: '70', 가슴단면: '55' });
  assert.deepEqual(r.others, [{ name: '밑단단면', value: 30 }]);
});
