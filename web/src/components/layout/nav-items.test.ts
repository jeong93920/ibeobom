import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NAV_ITEMS, isActivePath } from './nav-items.ts';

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

test('메뉴 주소와 이름이 겹치지 않음', () => {
  const hrefs = NAV_ITEMS.map((item) => item.href);
  const labels = NAV_ITEMS.map((item) => item.label);
  assert.equal(new Set(hrefs).size, hrefs.length);
  assert.equal(new Set(labels).size, labels.length);
});

test('피팅룸 메뉴는 장바구니 옷을 입혀 보는 화면으로 감', () => {
  assert.equal(NAV_ITEMS.find((item) => item.label === '피팅룸')?.href, '/fitting-room');
  assert.ok(NAV_ITEMS.some((item) => item.href === '/closet'));
});
