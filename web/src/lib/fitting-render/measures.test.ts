import assert from 'node:assert/strict';
import { test } from 'node:test';
import { outlineMeasures } from './measures.ts';

const top = { category: 'top' as const, unit: 'cm' as const, sizes: { M: { length: 70, chest: 54 }, L: { chest: 56 } as never } };

test('상의는 없는 어깨·소매를 채운다 (반팔은 이름으로)', () => {
  assert.deepEqual(outlineMeasures('top', top, 'M', '흰 반팔 티'), { length: 70, chest: 54, shoulder: 54 * 0.9, sleeve: 22 });
  assert.equal(outlineMeasures('top', top, 'M', '맨투맨')?.sleeve, 60);
});

test('총장이 없거나 사이즈가 없으면 null', () => {
  assert.equal(outlineMeasures('top', top, 'L', '티'), null);
  assert.equal(outlineMeasures('top', top, 'XL', '티'), null);
  assert.equal(outlineMeasures('top', null, 'M', '티'), null);
});

test('하의는 밴딩 여부를 이름으로 본다', () => {
  const t = { category: 'bottom' as const, unit: 'cm' as const, sizes: { L: { length: 100, waist: 37 } } };
  const m = outlineMeasures('bottom', t, 'L', '스웨트 팬츠');
  assert.equal(m?.band, true);
  assert.equal(m?.hip, 49);
});
