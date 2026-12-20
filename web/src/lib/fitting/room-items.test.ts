import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  fittingStart,
  fromCart,
  fromCloset,
  initialWorn,
  measureText,
  photoOverrides,
  sizeDiffText,
  sizesOf,
  toggleWorn,
  type CartEntry,
  type ClosetEntry,
} from './room-items.ts';

const row = (size: string, length: number, chest: number) => ({
  size,
  measurements: [
    { name: '총장', value: length },
    { name: '가슴단면', value: chest, basis: 'flat' as const },
  ],
});

function cart(id: string, over: Partial<CartEntry['product']> = {}, rest: Partial<CartEntry> = {}): CartEntry {
  return {
    id,
    selected_size: 'M',
    overrides: {},
    ...rest,
    product: {
      name: '니트',
      brand: '브랜드',
      category: 'top',
      images: ['https://img/a.jpg', 'https://img/b.jpg'],
      size_table: { unit: 'cm', rows: [row('M', 68, 55), row('L', 70, 57.5)] },
      info_status: 'ready',
      ...over,
    },
  };
}

test('담아 둔 사이즈와 실측표를 그대로 쓴다', () => {
  const item = fromCart(cart('a', {}, { selected_size: ' m ' }));
  assert.equal(item.savedSize, 'M');
  assert.deepEqual(sizesOf(item.sizeTable), ['M', 'L']);
  assert.equal(measureText(item.sizeTable, 'M'), '총장 68cm · 가슴단면 55cm');
});

test('사이즈를 바꾸면 담아 둔 사이즈와의 차이를 알려준다', () => {
  const item = fromCart(cart('a'));
  assert.equal(sizeDiffText(item, 'L'), 'M 사이즈보다 총장 +2cm, 가슴단면 +2.5cm');
  assert.equal(sizeDiffText({ ...item, savedSize: 'L' }, 'M'), 'L 사이즈보다 총장 −2cm, 가슴단면 −2.5cm');
  assert.equal(sizeDiffText(item, 'M'), null);
  assert.equal(sizeDiffText({ ...item, savedSize: 'XL' }, 'M'), null);
});

test('직접 넣은 실측은 그 사이즈에만 쓰고 다른 사이즈는 쇼핑몰 실측을 쓴다', () => {
  const overrides = { measurements: [{ name: '총장', value: 80 }], measurementsSize: 'M' };
  const item = fromCart(cart('a', {}, { overrides }));
  const { sizeTable } = item;
  assert.equal(sizeTable?.sizes.M.length, 80);
  assert.equal(sizeTable?.sizes.L.length, 70);
  // 직접 넣은 값이 더 커서 L이 짧게 나와도 왜 그런지 알 수 있게
  assert.equal(sizeDiffText(item, 'L'), '직접 넣은 M 실측보다 총장 −10cm');
  assert.equal(fromCart(cart('b')).ownSize, null);
});

test('실측표 한 줄이 잘못돼도 나머지 사이즈는 쓴다', () => {
  const bad = { size: 'L', measurements: [{ name: '가슴단면', value: 57 }] };
  const item = fromCart(cart('a', { size_table: { unit: 'cm', rows: [row('M', 68, 55), bad] } }));
  assert.deepEqual(sizesOf(item.sizeTable), ['M']);
});

test('옷 종류를 모르거나 실측표가 없어도 멈추지 않는다', () => {
  const other = fromCart(cart('a', { category: 'other', images: [], size_table: null }));
  assert.equal(other.category, null);
  assert.equal(other.sizeTable, null);
  assert.deepEqual(toggleWorn([other], [], 'a'), []);
});

test('실측표가 빈 채로 담긴 옷도 멈추지 않는다', () => {
  const item = fromCart(cart('a', { size_table: { unit: 'cm', rows: [] } }));
  assert.equal(item.sizeTable, null);
  assert.equal(item.ownSize, null);
});

test('같은 종류는 바꿔 입고, 다시 누르면 벗는다', () => {
  const items = [fromCart(cart('top1')), fromCart(cart('top2')), fromCart(cart('pants', { category: 'bottom' }))];
  assert.deepEqual(toggleWorn(items, ['top1', 'pants'], 'top2'), ['pants', 'top2']);
  assert.deepEqual(toggleWorn(items, ['pants', 'top2'], 'top2'), ['pants']);
});

test('장바구니에서 여러 벌을 골라 오면 종류마다 첫 번째 옷을 입힌다', () => {
  const items = [fromCart(cart('top1')), fromCart(cart('top2')), fromCart(cart('pants', { category: 'bottom' }))];
  assert.deepEqual(initialWorn(items, ['top2', 'nope', 'top1', 'pants']), ['top2', 'pants']);
});

test('내 옷장 옷: 실측을 넣었으면 쓰고, 없으면 기본 크기로 그린다', () => {
  const base = {
    id: 'c', source: 'uploaded' as const, category: 'bottom', name: '내 하의', brand: null,
    image_url: 'https://img/c.png', selected_size: null, size_table: null,
  };
  const measured = fromCloset({ ...base, measurements: { length: 101, waist: 38 } });
  assert.equal(measured.isCutout, true);
  assert.equal(measureText(measured.sizeTable, measured.savedSize), '총장 101cm · 허리단면 38cm');
  assert.equal(fromCloset({ ...base, measurements: { waist: 38 } }).sizeTable, null);
  assert.equal(fromCloset({ ...base, measurements: null }).sizeTable, null);
});

test('사진을 저장해도 채워 둔 값은 남고, 다른 사이즈 실측이 섞이면 저장하지 않는다', () => {
  const overrides = { name: '내 니트', measurements: [{ name: '총장', value: 80 }], measurementsSize: 'M' };
  const item = fromCart(cart('a', {}, { overrides }));
  assert.deepEqual(photoOverrides(item, 'M', 'https://img/b.jpg'), {
    name: '내 니트', category: undefined, measurements: overrides.measurements, imageUrl: 'https://img/b.jpg',
  });
  assert.equal(photoOverrides(item, 'L', 'https://img/b.jpg'), null);
});

test('AI 피팅: 고르고 온 옷을 입히고 그 옷부터 AI에 맡긴다', () => {
  const items = [
    fromCart(cart('top1')),
    fromCart(cart('top2')),
    fromCart(cart('outer1', { category: 'outer' })),
    fromCart(cart('bottom1', { category: 'bottom' })),
    fromCart(cart('unknown', { category: '' })),
  ];
  const r = fittingStart(items, ['bottom1', 'top2', 'top1', 'top2', 'unknown', 'closet9'], 3);
  // 같은 종류를 두 벌 고르면 먼저 고른 옷을 입히고, 고르지 않은 아우터는 입히지 않는다
  assert.deepEqual(r.worn, ['bottom1', 'top2']);
  assert.deepEqual(r.auto, ['bottom1', 'top2', 'top1']);
  assert.equal(r.missing, 1);
});

test('AI 피팅: 고른 옷이 없거나 입힐 수 없으면 종류마다 첫 옷을 입힌다', () => {
  const items = [fromCart(cart('top1')), fromCart(cart('top2')), fromCart(cart('bottom1', { category: 'bottom' }))];
  for (const ids of [[], [''], ['closet9']]) {
    const r = fittingStart(items, ids, 6);
    assert.deepEqual(r.worn, ['top1', 'bottom1']);
    assert.deepEqual(r.auto, ['top1', 'bottom1', 'top2']);
  }
  assert.deepEqual(fittingStart([], [], 6), { worn: [], auto: [], missing: 0 });
});

test('AI 피팅: 산 옷은 장바구니 옷과 섞어 입히고, 직접 올린 옷은 먼저 AI에 맡기지 않는다', () => {
  const owned = (id: string, over: Partial<ClosetEntry> = {}) =>
    fromCloset({
      id,
      source: 'purchased',
      category: 'bottom',
      name: '청바지',
      brand: null,
      image_url: 'https://img/j.jpg',
      selected_size: '30',
      size_table: { unit: 'cm', rows: [{ size: '30', measurements: [{ name: '총장', value: 101 }] }] },
      measurements: null,
      ...over,
    });
  const photo = owned('photo', { source: 'uploaded', selected_size: null, size_table: null });
  const items = [fromCart(cart('top1')), fromCart(cart('top2')), photo, owned('own1'), owned('own2')];

  const r = fittingStart(items, [], 6);
  assert.deepEqual(r.worn, ['top1', 'own1']);
  // 입어 두지 않은 산 옷(own2)은 누를 때만 AI에 맡긴다
  assert.deepEqual(r.auto, ['top1', 'own1', 'top2']);

  // 코디 보드에서 골라 와도 올린 사진은 누르기 전에 보내지 않는다
  const asked = fittingStart(items, ['photo'], 6);
  assert.deepEqual(asked.worn, ['photo']);
  assert.deepEqual(asked.auto, ['top1', 'top2']);
  assert.equal(asked.missing, 0);
});
