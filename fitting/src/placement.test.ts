import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { RgbaImage } from './cutout.ts';
import {
  calculateGarmentPlacement,
  DEFAULT_LENGTH_CM,
  fitToMeasure,
  measureGarmentImage,
  widthMeasure,
  type SizeTable,
} from './placement.ts';

const mannequin = { centerXCm: 0, shoulderYCm: 28.5, waistYCm: 73.5 };

const topTable: SizeTable = {
  category: 'top',
  unit: 'cm',
  sizes: { M: { length: 70, chest: 56 }, L: { length: 72, chest: 58 } },
};
const bottomTable: SizeTable = { category: 'bottom', unit: 'cm', sizes: { M: { length: 100, waist: 40 } } };

function transparent(width: number, height: number): RgbaImage {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

function paint(img: RgbaImage, x: number, y: number, w: number, h: number) {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) img.data.set([30, 40, 80, 255], (yy * img.width + xx) * 4);
  }
}

// 몸통 40px 폭, 밑단이 80px. 양쪽 소매가 몸통에 붙어서 100px까지 내려옴 (긴소매 단독컷)
function longSleeveTop() {
  const img = transparent(120, 100);
  paint(img, 40, 0, 40, 80); // 몸통
  paint(img, 0, 0, 40, 100); // 왼소매
  paint(img, 80, 0, 40, 100); // 오른소매
  // 몸통 아래쪽 줄에서는 소매와 몸통 사이를 띄움
  for (let y = 50; y < 100; y++) for (const x of [39, 80]) img.data[(y * 120 + x) * 4 + 3] = 0;
  return img;
}

test('#48과 같은 동작: 총장은 실측, 폭은 이미지 비율, 가운데 정렬', () => {
  const p = calculateGarmentPlacement({
    category: 'top', sizeTable: topTable, selectedSize: 'M', imageWidth: 600, imageHeight: 700, mannequin,
  });
  assert.equal(p.heightCm, 70);
  assert.equal(p.widthCm, 60);
  assert.equal(p.xCm, -30);
  assert.equal(p.yCm, 28.5);
  assert.equal(p.usedFallback, false);
});

test('하의는 허리선에 맞춘다', () => {
  const p = calculateGarmentPlacement({
    category: 'bottom', sizeTable: bottomTable, selectedSize: 'M', imageWidth: 50, imageHeight: 100, mannequin,
  });
  assert.equal(p.yCm, 73.5);
});

test('실측표가 없으면 종류별 기본 총장', () => {
  const p = calculateGarmentPlacement({
    category: 'outer', sizeTable: null, selectedSize: 'M', imageWidth: 100, imageHeight: 100, mannequin,
  });
  assert.equal(p.heightCm, DEFAULT_LENGTH_CM.outer);
  assert.equal(p.usedFallback, true);
});

test('종류가 다른 실측표나 잘못된 이미지 크기는 에러', () => {
  assert.throws(() =>
    calculateGarmentPlacement({ category: 'bottom', sizeTable: topTable, selectedSize: 'M', imageWidth: 1, imageHeight: 1, mannequin }),
  );
  assert.throws(() =>
    calculateGarmentPlacement({ category: 'top', sizeTable: topTable, selectedSize: 'M', imageWidth: 0, imageHeight: 1, mannequin }),
  );
});

test('가로를 맞출 실측: 상의는 가슴, 하의는 허리', () => {
  assert.equal(widthMeasure(topTable, 'L'), 58);
  assert.equal(widthMeasure(bottomTable, 'M'), 40);
  assert.equal(widthMeasure(topTable, 'XL'), null);
  assert.equal(widthMeasure(null, 'M'), null);
});

test('긴소매 단독컷: 밑단까지를 총장으로, 소매를 뺀 몸통 폭을 잰다', () => {
  const m = measureGarmentImage(longSleeveTop(), 'top');
  assert.equal(m.lengthRatio, 0.8);
  assert.equal(m.widthRatio, 40 / 120);
});

test('하의는 이미지 높이 전체가 총장이고 허리 밴드 폭을 잰다', () => {
  const img = transparent(100, 200);
  paint(img, 20, 0, 60, 20); // 허리
  paint(img, 20, 20, 25, 180); // 왼다리
  paint(img, 55, 20, 25, 180); // 오른다리
  const m = measureGarmentImage(img, 'bottom');
  assert.equal(m.lengthRatio, 1);
  assert.equal(m.widthRatio, 0.6);
});

test('fitToMeasure: 총장 비율만큼 키우고 몸통 폭을 실측에 맞춘다', () => {
  const base = { widthCm: 84, heightCm: 70, xCm: -42, yCm: 28.5, usedFallback: false };
  const p = fitToMeasure(base, { measure: { lengthRatio: 0.8, widthRatio: 0.5 }, measureCm: 56, centerXCm: 0 });
  assert.equal(p.heightCm, 87.5); // 70 / 0.8
  assert.equal(p.widthCm, 112); // 56 / 0.5 (비율 유지했다면 105)
  assert.equal(p.xCm, -56);
  assert.equal(p.yCm, 28.5);
  assert.equal(p.widthFitted, true);
});

test('fitToMeasure: 잰 값이 너무 다르면 가로는 비율대로 둔다', () => {
  const base = { widthCm: 60, heightCm: 70, xCm: -30, yCm: 28.5, usedFallback: false };
  const p = fitToMeasure(base, { measure: { lengthRatio: 1, widthRatio: 0.2 }, measureCm: 56, centerXCm: 0 });
  assert.equal(p.widthCm, 60);
  assert.equal(p.widthFitted, false);
});

test('fitToMeasure: 기본 크기를 쓴 옷이나 잰 값이 없으면 가로를 건드리지 않는다', () => {
  const base = { widthCm: 60, heightCm: 65, xCm: -30, yCm: 28.5, usedFallback: true };
  assert.equal(fitToMeasure(base, { measure: { lengthRatio: 1, widthRatio: 0.5 }, measureCm: 56, centerXCm: 0 }).widthFitted, false);
  assert.deepEqual(fitToMeasure({ ...base, usedFallback: false }, { measure: null, measureCm: 56, centerXCm: 0 }), {
    ...base,
    usedFallback: false,
    widthFitted: false,
  });
});
