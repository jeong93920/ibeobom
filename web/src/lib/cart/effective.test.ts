import { test } from 'node:test';
import assert from 'node:assert/strict';
import { effectiveItem, normalizeSizeTable } from './effective.ts';

const product = {
  name: '와플 티셔츠',
  brand: '튜드먼트',
  category: 'top',
  images: ['https://img/a.jpg'],
  size_table: {
    unit: 'cm',
    rows: [
      { size: 'S', measurements: [{ name: '총장', value: 66 }] },
      { size: 'M', measurements: [{ name: '총장', value: 68 }] },
    ],
  },
  info_status: 'ready' as const,
};

test('장바구니에서 사이즈만 바꾸면 이전 사이즈 실측 대신 쇼핑몰 실측표를 쓴다 (#64 리뷰)', () => {
  const overrides = { measurements: [{ name: '총장', value: 99 }], measurementsSize: 'S' };
  const s = effectiveItem({ selected_size: 'S', overrides }, product);
  assert.equal(s.sizeTable?.rows[0].measurements[0].value, 99);

  const m = effectiveItem({ selected_size: 'M', overrides }, product);
  assert.deepEqual(m.sizeTable, product.size_table);
  assert.deepEqual(m.needsFix, []);
});

test('DB 값 모양이 이상해도 멈추지 않는다', () => {
  const e = effectiveItem(
    { selected_size: 'M', overrides: 'oops' },
    { ...product, category: 'shoes', images: null as unknown as string[], size_table: { rows: 'x' } },
  );
  assert.equal(e.category, 'other');
  assert.deepEqual(e.needsFix, ['category', 'image', 'measurements']);
});

test('실측표 줄 중 모양이 틀린 줄은 뺀다', () => {
  assert.deepEqual(normalizeSizeTable({ rows: [{ size: 'S', measurements: [] }, { size: 1 }, null] }), {
    unit: 'cm',
    rows: [{ size: 'S', measurements: [] }],
  });
  assert.equal(normalizeSizeTable(null), null);
});
