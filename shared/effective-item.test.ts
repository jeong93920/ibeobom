import { test } from 'node:test';
import assert from 'node:assert/strict';
import { effectiveItem, needsRedraw, sameSize } from './effective-item.ts';

const table = {
  unit: 'cm' as const,
  rows: [
    { size: 'M', measurements: [{ name: '총장', value: 70 }, { name: '가슴단면', value: 55, basis: 'flat' as const }] },
    { size: 'L', measurements: [{ name: '총장', value: 72 }] },
  ],
};

const ready = {
  name: '코튼 반팔 티셔츠',
  brand: '브랜드',
  category: 'top' as const,
  images: ['https://img/a.jpg', 'https://img/b.jpg'],
  size_table: table,
  info_status: 'ready' as const,
};

// 모바일에서 무신사 링크로 담은 상품 (#59)
const pending = {
  name: '무신사 상품 7708109',
  brand: '',
  category: 'other' as const,
  images: [],
  size_table: null,
  info_status: 'pending' as const,
};

test('정보가 다 있으면 상품 값을 그대로 쓰고 채울 것이 없다', () => {
  const e = effectiveItem({ selected_size: 'M', overrides: {} }, ready);
  assert.equal(e.name, '코튼 반팔 티셔츠');
  assert.equal(e.image, 'https://img/a.jpg');
  assert.equal(e.sizeTable, table);
  assert.deepEqual(e.needsFix, []);
});

test('정보 대기 중 상품은 이름, 종류, 이미지, 실측을 채워야 한다', () => {
  const e = effectiveItem({ selected_size: '', overrides: {} }, pending);
  assert.deepEqual(e.needsFix, ['name', 'category', 'image', 'size', 'measurements']);
  assert.equal(e.image, null);
  assert.equal(e.sizeTable, null);
});

test('사용자가 채운 값이 상품 값보다 먼저다', () => {
  const e = effectiveItem(
    {
      selected_size: 'L',
      overrides: {
        name: '  와이드 카고 팬츠 ',
        category: 'bottom',
        measurements: [{ name: '총장', value: 105 }, { name: '허리단면', value: 40, basis: 'flat' }],
        measurementsSize: 'L',
      },
    },
    pending,
  );
  assert.equal(e.name, '와이드 카고 팬츠');
  assert.equal(e.category, 'bottom');
  assert.deepEqual(e.sizeTable, {
    unit: 'cm',
    rows: [{ size: 'L', measurements: [{ name: '총장', value: 105 }, { name: '허리단면', value: 40, basis: 'flat' }] }],
  });
  // 이미지는 상품 이미지 중에서만 고르므로 여전히 비어 있다 (사진 올리기는 2단계)
  assert.deepEqual(e.needsFix, ['image']);
});

test('사이즈를 바꾸면 이전 사이즈에 넣은 실측은 쓰지 않고 쇼핑몰 실측표로 돌아간다 (리뷰에서 찾은 문제)', () => {
  const overrides = { measurements: [{ name: '총장', value: 99 }], measurementsSize: 'S' };
  const e = effectiveItem({ selected_size: 'M', overrides }, ready);
  assert.equal(e.sizeTable, table);
  assert.deepEqual(e.needsFix, []);
  // 실측표에 없는 사이즈로 바꾸면 다시 채워야 한다
  assert.deepEqual(effectiveItem({ selected_size: 'XL', overrides }, ready).needsFix, ['measurements']);
  // 넣은 사이즈로 돌아오면 다시 쓴다 (대소문자 무시)
  assert.equal(effectiveItem({ selected_size: 's', overrides }, ready).sizeTable?.rows[0].measurements[0].value, 99);
});

test('어느 사이즈 실측인지 모르는 값은 쓰지 않는다', () => {
  const e = effectiveItem({ selected_size: 'XL', overrides: { measurements: [{ name: '총장', value: 99 }] } }, ready);
  assert.deepEqual(e.needsFix, ['measurements']);
});

test('고른 이미지가 상품 이미지 목록에 있으면 그걸 쓴다', () => {
  const e = effectiveItem({ selected_size: 'M', overrides: { imageUrl: 'https://img/b.jpg' } }, ready);
  assert.equal(e.image, 'https://img/b.jpg');
});

test('고른 이미지가 목록에서 사라졌으면 첫 번째 이미지로 돌아간다', () => {
  const e = effectiveItem({ selected_size: 'M', overrides: { imageUrl: 'https://evil/x.jpg' } }, ready);
  assert.equal(e.image, 'https://img/a.jpg');
});

test('고른 사이즈가 실측표에 없으면 실측을 채워야 한다 (29CM 컬러+사이즈 상품 등)', () => {
  const e = effectiveItem({ selected_size: 'XL', overrides: {} }, ready);
  assert.deepEqual(e.needsFix, ['measurements']);
  // 표 자체는 그대로 넘겨서 피팅룸이 다른 사이즈를 보여 줄 수는 있게 한다
  assert.equal(e.sizeTable, table);
});

test('실측표가 이미지라 없을 때 (29CM)', () => {
  const e = effectiveItem({ selected_size: 'M', overrides: {} }, { ...ready, size_table: null });
  assert.deepEqual(e.needsFix, ['measurements']);
});

test('사이즈 이름은 대소문자와 앞뒤 공백을 무시하고 비교한다', () => {
  assert.equal(sameSize(' m ', 'M'), true);
  assert.equal(sameSize('M', 'L'), false);
  const e = effectiveItem({ selected_size: 'm', overrides: {} }, ready);
  assert.deepEqual(e.needsFix, []);
});

// 29CM 4044692: 옵션은 "2_Size", 실측표는 "2"
test('옵션 이름에 붙은 "Size"는 빼고 비교한다', () => {
  assert.equal(sameSize('2_Size', '2'), true);
  assert.equal(sameSize('SIZE 2', '2 사이즈'), true);
  assert.equal(sameSize('1_Size', '2'), false);
  assert.equal(sameSize('Size', 'M'), false);
  assert.equal(sameSize('1 SIZE (women)', '2 SIZE (men)'), false);
});

test('종류를 못 정한 상품은 사용자가 종류를 골라야 한다', () => {
  const e = effectiveItem({ selected_size: 'M', overrides: {} }, { ...ready, category: 'other' });
  assert.deepEqual(e.needsFix, ['category']);
  const fixed = effectiveItem({ selected_size: 'M', overrides: { category: 'outer' } }, { ...ready, category: 'other' });
  assert.deepEqual(fixed.needsFix, []);
});

test('overrides가 비어 있는 옛 데이터도 처리한다', () => {
  const e = effectiveItem({ selected_size: 'M', overrides: undefined as never }, ready);
  assert.deepEqual(e.needsFix, []);
});

test('다른 색상 사진을 고르거나 처음 사진으로 되돌리면 사진이 바뀐 것으로 본다', () => {
  const item = (imageUrl?: string) => ({ selected_size: 'M', overrides: imageUrl ? { imageUrl } : {} });
  assert.equal(needsRedraw(item(), { imageUrl: 'https://img/b.jpg' }, ready), true);
  assert.equal(needsRedraw(item('https://img/b.jpg'), {}, ready), true);
  // 실측만 고쳤거나, 고르지 않은 것과 첫 사진을 고른 것은 같은 사진이다
  assert.equal(needsRedraw(item('https://img/b.jpg'), { imageUrl: 'https://img/b.jpg', name: '티' }, ready), false);
  assert.equal(needsRedraw(item(), { imageUrl: 'https://img/a.jpg' }, ready), false);
});

test('색상을 바꾸면 다시 입힌다', () => {
  const item = { selected_size: 'M', overrides: { color: '블랙' } };
  assert.equal(needsRedraw(item, { color: '네이비' }, ready), true);
  assert.equal(needsRedraw(item, {}, ready), true);
  assert.equal(needsRedraw(item, { color: '블랙', colors: ['블랙', '네이비'] }, ready), false);
});
