import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasMeasures, outlineMeasures, wearMeasures } from './measures.ts';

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

test('실측표가 없는 옷은 보통 치수로 입힌다', () => {
  assert.equal(hasMeasures('bottom', null, '데님'), false);
  assert.equal(wearMeasures('bottom', null, 'M', '데님')?.length, 103);
  assert.equal(wearMeasures('bottom', null, 'M', '나일론 쇼츠')?.length, 50);
  assert.equal(wearMeasures('bottom', null, 'M', '와이드 데님')?.hem, 28);
  assert.equal(wearMeasures('outer', null, '95', '다운 자켓')?.chest, 60);
});

test('실측이 있는 옷은 실측만 쓴다', () => {
  assert.equal(wearMeasures('top', top, 'M', '티')?.length, 70);
  assert.equal(wearMeasures('top', top, 'L', '티'), null);
});
