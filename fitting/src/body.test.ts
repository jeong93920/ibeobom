import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBody, toGeometry, COLLAR_ABOVE_SHOULDER_CM } from './body.ts';

const base = { heightCm: 175, weightKg: 67 };

test('기준선은 위에서 아래 순서로 놓인다', () => {
  const b = makeBody(base);
  const ys = [b.neckY, b.shoulderY, b.chestY, b.waistY, b.pantsWaistY, b.hipY, b.crotchY, b.kneeY, b.ankleY];
  for (let i = 1; i < ys.length; i++) assert.ok(ys[i] > ys[i - 1], `${i}번째 기준선 순서가 틀림`);
  assert.ok(b.ankleY < b.heightCm);
});

test('175cm 보통 체형이면 어깨너비가 40~50cm 사이', () => {
  const b = makeBody(base);
  assert.ok(b.shoulderWidth > 40 && b.shoulderWidth < 50, `어깨너비 ${b.shoulderWidth}`);
});

test('키가 크면 기준선도 같이 내려간다', () => {
  const short = makeBody({ ...base, heightCm: 160 });
  const tall = makeBody({ ...base, heightCm: 190 });
  assert.ok(tall.pantsWaistY > short.pantsWaistY);
  assert.ok(tall.shoulderWidth > short.shoulderWidth);
});

test('체형이 통통할수록 폭이 넓어진다', () => {
  const slim = makeBody({ ...base, bodyType: 'slim' });
  const normal = makeBody({ ...base, bodyType: 'normal' });
  const chubby = makeBody({ ...base, bodyType: 'chubby' });
  assert.ok(slim.waistWidth < normal.waistWidth && normal.waistWidth < chubby.waistWidth);
  assert.ok(slim.hipWidth < normal.hipWidth && normal.hipWidth < chubby.hipWidth);
});

test('세부 치수를 넣으면 그 값을 쓴다', () => {
  const b = makeBody({ ...base, shoulderCm: 46, waistCircumferenceCm: 80 });
  assert.equal(b.shoulderWidth, 46);
  assert.equal(b.waistWidth, 80 / 2.9);
});

test('세부 치수가 0이거나 비어 있으면 자동 계산', () => {
  const auto = makeBody(base);
  const zero = makeBody({ ...base, shoulderCm: 0, waistCircumferenceCm: 0 });
  assert.equal(zero.shoulderWidth, auto.shoulderWidth);
  assert.equal(zero.waistWidth, auto.waistWidth);
});

test('범위를 벗어난 키·몸무게는 오류', () => {
  assert.throws(() => makeBody({ ...base, heightCm: 120 }));
  assert.throws(() => makeBody({ ...base, heightCm: Number.NaN }));
  assert.throws(() => makeBody({ ...base, weightKg: 200 }));
});

test('C의 위치 계산에 넘길 좌표: 상의는 목 부분, 하의는 하의 허리선', () => {
  const b = makeBody(base);
  const g = toGeometry(b);
  assert.equal(g.centerXCm, 0);
  assert.equal(g.shoulderYCm, b.shoulderY - COLLAR_ABOVE_SHOULDER_CM);
  assert.equal(g.waistYCm, b.pantsWaistY);
});

test('세부 치수나 체형이 말이 안 되면 오류', () => {
  assert.throws(() => makeBody({ heightCm: 175, weightKg: 68, shoulderCm: 5 }), /어깨너비/);
  assert.throws(() => makeBody({ heightCm: 175, weightKg: 68, waistCircumferenceCm: 300 }), /허리둘레/);
  // @ts-expect-error 화면에서 잘못된 값이 넘어오는 경우
  assert.throws(() => makeBody({ heightCm: 175, weightKg: 68, bodyType: 'big' }), /체형/);
});
