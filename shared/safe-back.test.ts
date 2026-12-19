import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeBack } from './safe-back.ts';

test('우리 사이트 경로는 그대로 (주소 값, # 포함)', () => {
  assert.equal(safeBack('/cart'), '/cart');
  assert.equal(safeBack('/add?text=a#top'), '/add?text=a#top');
  assert.equal(safeBack(['/cart', '/x']), '/cart');
});

test('비었거나 /로 시작하지 않으면 처음으로', () => {
  assert.equal(safeBack(undefined), '/');
  assert.equal(safeBack(''), '/');
  assert.equal(safeBack('https://evil.example'), '/');
  assert.equal(safeBack('javascript:alert(1)'), '/');
});

test('다른 사이트로 가는 주소는 막는다', () => {
  assert.equal(safeBack('//evil.example'), '/');
  assert.equal(safeBack('/\\evil.example'), '/');
});

test('탭·줄바꿈으로 우회한 주소도 막는다 (리뷰에서 찾은 문제)', () => {
  assert.equal(safeBack('/\t/evil.example'), '/');
  assert.equal(safeBack('/\n/evil.example'), '/');
  assert.equal(safeBack('/\r\n/evil.example'), '/');
});

test('주소를 정리한 결과가 //로 시작해도 막는다', () => {
  assert.equal(safeBack('/.//evil.example'), '/');
  assert.equal(safeBack('/a/..//evil.example'), '/');
});

test('돌아갈 기본값을 바꿀 수 있다', () => {
  assert.equal(safeBack('//evil.example', '/cart'), '/cart');
});
