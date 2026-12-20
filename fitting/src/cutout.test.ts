import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkFlatLay,
  contentBox,
  cropTo,
  estimateBackground,
  isSkinTone,
  pickFlatLay,
  removeSolidBackground,
  type Rgb,
  type RgbaImage,
} from './cutout.ts';

const WHITE: Rgb = [250, 250, 250];
const NAVY: Rgb = [30, 40, 80];
const BEIGE: Rgb = [200, 185, 160];
const SKIN: Rgb = [225, 180, 150];

function blank(width: number, height: number, color: Rgb): RgbaImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set([...color, 255], i * 4);
  return { width, height, data };
}

function fillRect(img: RgbaImage, x: number, y: number, w: number, h: number, color: Rgb) {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) img.data.set([...color, 255], (yy * img.width + xx) * 4);
  }
}

function alphaAt(img: RgbaImage, x: number, y: number) {
  return img.data[(y * img.width + x) * 4 + 3];
}

// 흰 배경 가운데에 옷 하나가 놓인 단독컷
function flatLay(color: Rgb = NAVY) {
  const img = blank(100, 120, WHITE);
  fillRect(img, 25, 20, 50, 80, color);
  return img;
}

// 머리(살색)가 위에 있고 다리가 아래 가장자리에서 잘린 착용컷
function modelShot() {
  const img = blank(100, 120, WHITE);
  fillRect(img, 42, 10, 16, 18, SKIN);
  fillRect(img, 30, 28, 40, 92, NAVY);
  return img;
}

test('모서리 평균을 배경색으로 본다', () => {
  assert.deepEqual(estimateBackground(flatLay()), WHITE);
});

test('배경은 지우고 옷은 남긴다', () => {
  const r = removeSolidBackground(flatLay());
  assert.equal(alphaAt(r.image, 2, 2), 0);
  assert.equal(alphaAt(r.image, 50, 60), 255);
  assert.deepEqual(r.box, { x: 25, y: 20, width: 50, height: 80 });
  assert.ok(Math.abs(r.removedRatio - (1 - (50 * 80) / (100 * 120))) < 1e-9);
});

test('입력 이미지는 바꾸지 않는다', () => {
  const img = flatLay();
  removeSolidBackground(img);
  assert.equal(alphaAt(img, 2, 2), 255);
});

test('옷 안쪽의 배경색 무늬는 가장자리와 이어지지 않으면 남긴다', () => {
  const img = flatLay();
  fillRect(img, 45, 50, 10, 10, WHITE);
  const r = removeSolidBackground(img);
  assert.equal(alphaAt(r.image, 50, 55), 255);
});

test('cropTo는 상자만큼 잘라낸다', () => {
  const r = removeSolidBackground(flatLay());
  const cropped = cropTo(r.image, r.box!);
  assert.equal(cropped.width, 50);
  assert.equal(cropped.height, 80);
  assert.deepEqual(contentBox(cropped), { x: 0, y: 0, width: 50, height: 80 });
});

test('다 지워지면 상자는 null', () => {
  assert.equal(removeSolidBackground(blank(20, 20, WHITE)).box, null);
});

test('살색 판별', () => {
  assert.equal(isSkinTone(SKIN), true);
  assert.equal(isSkinTone(NAVY), false);
  assert.equal(isSkinTone(WHITE), false);
});

test('단색 배경 단독컷은 단독컷으로 본다', () => {
  const c = checkFlatLay(flatLay());
  assert.equal(c.flatLay, true);
  assert.deepEqual(c.reasons, []);
  assert.equal(c.score, 1);
});

test('베이지 옷은 살색 범위에 걸려도 단독컷으로 본다', () => {
  assert.equal(isSkinTone(BEIGE), true);
  assert.equal(checkFlatLay(flatLay(BEIGE)).flatLay, true);
});

test('위쪽이 살색이고 가장자리에서 잘린 착용컷은 아니라고 본다', () => {
  const c = checkFlatLay(modelShot());
  assert.equal(c.flatLay, false);
  assert.ok(c.reasons.includes('옷이 사진 가장자리에서 잘림'));
  assert.ok(c.reasons.includes('위쪽에 살색이 많음 (모델 착용컷일 수 있음)'));
});

test('배경이 여러 색이면 아니라고 본다', () => {
  const img = flatLay();
  fillRect(img, 0, 90, 100, 30, [120, 100, 80]); // 바닥
  const c = checkFlatLay(img);
  assert.equal(c.flatLay, false);
  assert.ok(c.reasons.includes('배경이 한 가지 색이 아님'));
});

test('흰 배경 앞의 흰 옷이 조각만 남으면 단독컷으로 보지 않는다', () => {
  const img = flatLay([232, 232, 232]);
  // 주름 그림자만 기본 오차를 넘어서 남는다
  fillRect(img, 45, 30, 12, 60, [200, 200, 200]);
  const check = checkFlatLay(img);
  assert.equal(check.leaked, true);
  assert.equal(check.flatLay, false);
  assert.equal(checkFlatLay(flatLay()).leaked, false);
});

test('여러 장 중 단독컷을 고르고, 없으면 null', () => {
  assert.equal(pickFlatLay([modelShot(), flatLay(), modelShot()]).index, 1);
  assert.equal(pickFlatLay([modelShot(), modelShot()]).index, null);
  assert.equal(pickFlatLay([]).index, null);
});

test('옷 테두리의 배경과 섞인 픽셀은 반투명하게 만든다', () => {
  const img = flatLay();
  fillRect(img, 24, 20, 1, 80, [200, 200, 205]); // 왼쪽 테두리에 흰색과 섞인 줄
  const r = removeSolidBackground(img);
  const a = alphaAt(r.image, 24, 60);
  assert.ok(a > 0 && a < 255, `테두리 알파 ${a}`);
  assert.equal(alphaAt(r.image, 30, 60), 255); // 안쪽은 그대로
});
