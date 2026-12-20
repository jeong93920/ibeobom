import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fillSizeChange, findSameCartItem, findSizelessCartItem, keepExistingProduct, keepSizeInfo, moreImages, sameColorRows, withColors } from './import-merge.ts';

const ready = { info_status: 'ready' as const };
const pending = { info_status: 'pending' as const };

test('처음 담는 상품은 저장한다', () => {
  assert.equal(keepExistingProduct(null, ready, 'server_fetch'), false);
  assert.equal(keepExistingProduct(null, pending, 'link'), false);
});

test('링크만 받은 정보로 덮어쓰지 않는다', () => {
  assert.equal(keepExistingProduct(ready, pending, 'link'), true);
  assert.equal(keepExistingProduct(pending, pending, 'link'), true);
});

test('서버가 읽은 29CM 정보는 이미 있는 정보를 덮어쓰지 않는다', () => {
  assert.equal(keepExistingProduct(ready, ready, 'server_fetch'), true);
});

test('정보 대기 중이던 상품은 서버가 읽은 정보로 채운다', () => {
  assert.equal(keepExistingProduct(pending, ready, 'server_fetch'), false);
});

test('확장 프로그램이 화면에서 읽은 정보는 항상 새로 저장한다', () => {
  assert.equal(keepExistingProduct(ready, ready, 'page'), false);
});

test('다시 담을 때 못 읽은 실측표와 사이즈 목록은 저장된 값을 남긴다', () => {
  const table = { unit: 'cm', rows: [] };
  const saved = { size_table: table, options: ['M', 'L'] };
  const empty = { name: '셔츠', size_table: null, options: [] as string[] };
  assert.deepEqual(keepSizeInfo(empty, saved), { name: '셔츠', size_table: table, options: ['M', 'L'] });
  const fresh = { name: '셔츠', size_table: { unit: 'cm', rows: [1] }, options: ['XL'] };
  assert.deepEqual(keepSizeInfo(fresh, saved), fresh);
  assert.deepEqual(keepSizeInfo(empty, null), empty);
});

const rows = [
  { id: 'a', selected_size: 'S', created_at: '2026-12-13T08:00:00Z' },
  { id: 'b', selected_size: 'M', created_at: '2026-12-13T15:00:00Z' },
];

test('같은 사이즈 항목을 찾는다 (대소문자 무시)', () => {
  assert.equal(findSameCartItem(rows, 'm')?.id, 'b');
  assert.equal(findSameCartItem(rows, 'L'), null);
});

test('사이즈 없이 담으면 같은 상품의 가장 최근 항목을 돌려준다', () => {
  assert.equal(findSameCartItem(rows, '')?.id, 'b');
  assert.equal(findSameCartItem([], ''), null);
});

test('사이즈를 골라 다시 담으면 사이즈 없이 담긴 항목을 채운다', () => {
  const blank = { id: 'c', selected_size: ' ', created_at: '2026-12-13T09:00:00Z' };
  assert.equal(findSameCartItem([...rows, blank], 'L'), null);
  assert.equal(findSizelessCartItem([...rows, blank], 'L')?.id, 'c');
  // 사이즈 빈 항목이 없거나 이번에도 사이즈가 없으면 채울 것이 없다
  assert.equal(findSizelessCartItem(rows, 'L'), null);
  assert.equal(findSizelessCartItem([...rows, blank], ''), null);
});

test('사이즈를 채울 때 사이즈 없이 넣어 둔 직접 실측도 그 사이즈에 묶는다', () => {
  const measurements = [{ name: '총장', value: 70 }];
  assert.deepEqual(fillSizeChange({ measurements, measurementsSize: '' }, 'L'), {
    selected_size: 'L',
    overrides: { measurements, measurementsSize: 'L' },
  });
  // 직접 넣은 실측이 없거나 이미 다른 사이즈에 묶여 있으면 사이즈만 바꾼다
  assert.deepEqual(fillSizeChange({}, 'L'), { selected_size: 'L' });
  assert.deepEqual(fillSizeChange(null, 'L'), { selected_size: 'L' });
  assert.deepEqual(fillSizeChange({ measurements, measurementsSize: 'M' }, 'L'), { selected_size: 'L' });
});

test('사이즈 없는 항목이 이미 있으면 그것을 고른다', () => {
  const withEmpty = [...rows, { id: 'c', selected_size: '', created_at: '2026-12-13T09:00:00Z' }];
  assert.equal(findSameCartItem(withEmpty, '')?.id, 'c');
});

test('담을 때 읽은 색상을 채우고, 안 고르면 전에 고른 색상을 남긴다', () => {
  assert.deepEqual(withColors(null, ['블랙', '네이비'], '네이비'), { colors: ['블랙', '네이비'], color: '네이비' });
  assert.deepEqual(withColors({ color: '블랙', name: '니트' }, ['블랙', '네이비'], undefined), {
    color: '블랙',
    name: '니트',
    colors: ['블랙', '네이비'],
  });
  assert.equal(withColors({ color: '블랙', colors: ['블랙', '네이비'] }, ['블랙', '네이비'], '블랙'), null);
  assert.equal(withColors({}, undefined, undefined), null);
});

test('같은 사이즈라도 다른 색상은 다른 옷으로 본다', () => {
  const rows = [{ overrides: { color: '블랙' } }, { overrides: {} }, { overrides: null }];
  assert.equal(sameColorRows(rows, '네이비').length, 2);
  assert.equal(sameColorRows(rows, '블랙').length, 3);
  assert.equal(sameColorRows(rows, undefined).length, 3);
});

test('저장된 상품도 사진을 더 읽었으면 늘리고, 있던 사진은 지우지 않는다', () => {
  assert.deepEqual(moreImages(['a', 'b'], ['a', 'b', 'c', 'd']), ['a', 'b', 'c', 'd']);
  assert.deepEqual(moreImages(['b', 'a'], ['a', 'b', 'c']), ['b', 'a', 'c']);
  assert.equal(moreImages(['a', 'b'], ['a', 'b']), null);
  assert.equal(moreImages(['a', 'x'], ['a', 'b', 'c']), null);
  assert.equal(moreImages(['a', 'b'], []), null);
  assert.deepEqual(moreImages(null, ['a']), ['a']);
});
