import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffText, drawOrder, fitNote, layerSrc, measureText, nearestBody, toggleWorn, type FitBody, type FitGarment } from './fit.ts';

const tee: FitGarment = {
  id: 'tee',
  name: '반팔 티',
  category: 'top',
  brand: '스탠다드',
  fit: { b: 'M' },
  sizes: ['S', 'M', 'L', 'XL'],
  measures: {
    S: [['총장', 66.5], ['가슴단면', 49]],
    M: [['총장', 68], ['가슴단면', 51.5]],
    L: [['총장', 70], ['가슴단면', 54]],
    XL: [['총장', 72], ['가슴단면', 56.5]],
  },
};
const sweat: FitGarment = { ...tee, id: 'sweat' };
const jean: FitGarment = { ...tee, id: 'jean', category: 'bottom', sizes: ['30', '32'], measures: {} };
const all = [tee, sweat, jean];

test('실측을 한 줄로', () => {
  assert.equal(measureText(tee, 'M'), '총장 68cm · 가슴단면 51.5cm');
  assert.equal(measureText(jean, '30'), '');
});

test('추천 사이즈와의 차이', () => {
  assert.equal(diffText(tee, 'M', 'L'), 'M보다 총장 +2cm, 가슴단면 +2.5cm');
  assert.equal(diffText(tee, 'M', 'S'), 'M보다 총장 −1.5cm, 가슴단면 −2.5cm');
  assert.equal(diffText(tee, 'M', 'M'), null);
  assert.equal(diffText(jean, '30', '32'), null);
});

test('추천보다 작은지 큰지', () => {
  assert.equal(fitNote(tee, 'M', 'M'), '이 몸에 가장 잘 맞는 사이즈예요');
  assert.equal(fitNote(tee, 'M', 'S'), '추천보다 한 치수 작아요');
  assert.equal(fitNote(tee, 'M', 'XL'), '이 몸에는 많이 커요');
});

test('같은 종류는 바꿔 입고, 다시 누르면 벗는다', () => {
  assert.deepEqual(toggleWorn(all, [], 'tee'), ['tee']);
  assert.deepEqual(toggleWorn(all, ['tee', 'jean'], 'sweat'), ['jean', 'sweat']);
  assert.deepEqual(toggleWorn(all, ['tee', 'jean'], 'tee'), ['jean']);
});

test('하의를 먼저 그린다', () => {
  assert.deepEqual(drawOrder(all, ['tee', 'jean']).map((g) => g.id), ['jean', 'tee']);
});

test('그림 주소', () => {
  assert.equal(layerSrc('m175-70', 'tee', '2XL'), '/ai-fitting/m175-70/tee-2XL.webp');
});

test('저장한 키·몸무게에 가장 가까운 마네킹', () => {
  const bodies: FitBody[] = [
    { id: 'f160-52', label: '', sex: 'f', heightCm: 160, weightKg: 52 },
    { id: 'm175-70', label: '', sex: 'm', heightCm: 175, weightKg: 70 },
    { id: 'm182-95', label: '', sex: 'm', heightCm: 182, weightKg: 95 },
  ];
  assert.equal(nearestBody(bodies, 158, 48).id, 'f160-52');
  assert.equal(nearestBody(bodies, 170, 65).id, 'm175-70');
  assert.equal(nearestBody(bodies, 178, 88).id, 'm182-95');
  assert.equal(nearestBody(bodies, 200, 130).id, 'm182-95');
  // 성별을 알면 같은 성별 중에서
  assert.equal(nearestBody(bodies, 170, 65, 'f').id, 'f160-52');
  assert.equal(nearestBody(bodies, 160, 52, 'm').id, 'm175-70');
});
