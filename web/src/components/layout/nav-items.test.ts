import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isActivePath } from './nav-items.ts';

test('같은 주소면 표시', () => {
  assert.equal(isActivePath('/cart', '/cart'), true);
});

test('아래 화면에서도 위 메뉴를 표시', () => {
  assert.equal(isActivePath('/cart/abc/fix', '/cart'), true);
});

test('앞부분만 같은 다른 주소는 표시하지 않음', () => {
  assert.equal(isActivePath('/cartoon', '/cart'), false);
  assert.equal(isActivePath('/', '/cart'), false);
});

test('주소를 아직 모르면 표시하지 않음', () => {
  assert.equal(isActivePath(null, '/cart'), false);
});
