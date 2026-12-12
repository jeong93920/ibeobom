import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBody } from './body.ts';
import { mannequinShapes, viewBox } from './shapes.ts';

const body = makeBody({ heightCm: 175, weightKg: 67 });

test('팔 2개와 몸통 path, 머리와 발 타원이 나온다', () => {
  const s = mannequinShapes(body);
  assert.equal(s.paths.length, 3);
  assert.equal(s.ellipses.length, 3);
  for (const d of s.paths) assert.match(d, /^M-?\d+\.\d+,\d+\.\d+( L-?\d+\.\d+,\d+\.\d+)+ Z$/);
});

test('몸통은 좌우 대칭', () => {
  const torso = mannequinShapes(body).paths[2];
  const xs = [...torso.matchAll(/[ML](-?\d+\.\d+),/g)].map((m) => Number(m[1]));
  const sum = xs.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum) < 0.1, `x 합 ${sum}`);
});

test('모든 점이 viewBox 안에 들어간다', () => {
  const [minX, minY, w, h] = viewBox(body).split(' ').map(Number);
  const s = mannequinShapes(body);
  for (const d of s.paths) {
    for (const [, x, y] of d.matchAll(/(-?\d+\.\d+),(\d+\.\d+)/g)) {
      assert.ok(Number(x) >= minX && Number(x) <= minX + w, `x ${x}`);
      assert.ok(Number(y) >= minY && Number(y) <= minY + h, `y ${y}`);
    }
  }
});

test('기준선은 어깨선과 하의 허리선', () => {
  const g = mannequinShapes(body).guides;
  assert.deepEqual(
    g.map((x) => x.y),
    [body.shoulderY, body.pantsWaistY],
  );
});
