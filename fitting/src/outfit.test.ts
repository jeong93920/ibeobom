import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBody, toGeometry } from './body.ts';
import { changeSize, dress, emptyOutfit, isWearing, toggleWear, type FittingItem } from './outfit.ts';
import type { PlaceFn } from './placement.ts';

const knit: FittingItem = {
  id: 'knit',
  category: 'top',
  sizeTable: { category: 'top', unit: 'cm', sizes: { M: { length: 68, chest: 56 }, L: { length: 71, chest: 59 } } },
  selectedSize: 'M',
  image: { width: 600, height: 700, measure: { lengthRatio: 1, widthRatio: 0.8 } },
};
const tee: FittingItem = { ...knit, id: 'tee', sizeTable: null, image: { width: 600, height: 700 } };
const coat: FittingItem = {
  id: 'coat',
  category: 'outer',
  sizeTable: { category: 'outer', unit: 'cm', sizes: { M: { length: 100, chest: 62 } } },
  selectedSize: 'M',
  image: { width: 500, height: 800 },
};
const jeans: FittingItem = {
  id: 'jeans',
  category: 'bottom',
  sizeTable: { category: 'bottom', unit: 'cm', sizes: { '30': { length: 102, waist: 40 } } },
  selectedSize: '30',
  image: { width: 300, height: 600, measure: { lengthRatio: 1, widthRatio: 0.7 } },
};

const geometry = toGeometry(makeBody({ heightCm: 175, weightKg: 68 }));

test('누르면 입히고 다시 누르면 벗긴다', () => {
  let o = toggleWear(emptyOutfit(), knit);
  assert.equal(isWearing(o, 'knit'), true);
  o = toggleWear(o, knit);
  assert.equal(isWearing(o, 'knit'), false);
});

test('같은 종류를 입히면 바꿔 입힌다', () => {
  const o = toggleWear(toggleWear(emptyOutfit(), knit), tee);
  assert.deepEqual(o.worn.map((w) => w.id), ['tee']);
});

test('상태는 새 객체로 돌려준다', () => {
  const before = emptyOutfit();
  toggleWear(before, knit);
  assert.equal(before.worn.length, 0);
});

test('그리는 순서는 하의 → 상의 → 아우터 (입힌 순서와 상관없음)', () => {
  let o = emptyOutfit();
  for (const item of [coat, knit, jeans]) o = toggleWear(o, item);
  assert.deepEqual(dress(o, geometry).map((l) => l.item.id), ['jeans', 'knit', 'coat']);
});

test('상의는 어깨선, 하의는 허리선에 맞추고 가운데 정렬', () => {
  const o = toggleWear(toggleWear(emptyOutfit(), knit), jeans);
  const [bottom, top] = dress(o, geometry);
  assert.equal(top.placement.yCm, geometry.shoulderYCm);
  assert.equal(bottom.placement.yCm, geometry.waistYCm);
  for (const l of [top, bottom]) assert.ok(Math.abs(l.placement.xCm + l.placement.widthCm / 2) < 1e-9);
});

test('사이즈를 M에서 L로 바꾸면 길이와 폭이 바로 바뀐다', () => {
  const m = toggleWear(emptyOutfit(), knit);
  const l = changeSize(m, 'knit', 'L');
  const [pm] = dress(m, geometry);
  const [pl] = dress(l, geometry);
  assert.equal(pm.placement.heightCm, 68);
  assert.equal(pl.placement.heightCm, 71);
  assert.equal(pm.placement.widthCm, 56 / 0.8);
  assert.equal(pl.placement.widthCm, 59 / 0.8);
});

test('실측표에 없는 사이즈로는 못 바꾼다', () => {
  assert.throws(() => changeSize(toggleWear(emptyOutfit(), knit), 'knit', 'XXL'));
});

test('실측표가 없으면 종류별 기본 크기', () => {
  const [l] = dress(toggleWear(emptyOutfit(), tee), geometry);
  assert.equal(l.placement.usedFallback, true);
  assert.equal(l.placement.heightCm, 65);
});

test('C의 계산 함수를 넣어서 쓸 수 있다', () => {
  const fake: PlaceFn = () => ({ widthCm: 10, heightCm: 20, xCm: -5, yCm: 1, usedFallback: false });
  const [l] = dress(toggleWear(emptyOutfit(), tee), geometry, fake);
  assert.equal(l.placement.heightCm, 20);
  assert.equal(l.placement.yCm, 1);
});
