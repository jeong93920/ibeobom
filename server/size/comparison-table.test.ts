import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildComparisonTable } from './comparison-table.ts';
import type { RawSizeTable } from '../parser/types.ts';

const table: RawSizeTable = {
  unit: 'cm',
  rows: [
    { size: 'S', measurements: [{ name: '총장', value: 67 }] },
    { size: 'M', measurements: [{ name: '총장', value: 70 }] },
    { size: 'L', measurements: [{ name: '총장', value: 73 }] },
  ],
};

const product = {
  name: '테스트 티셔츠',
  brand: '테스트 브랜드',
  category: 'top' as const,
  images: [],
  size_table: table,
  info_status: 'ready' as const,
};

test('장바구니 항목이 없으면 원본 실측표를 사용한다', () => {
  const result = buildComparisonTable(product);

  assert.equal(result.category, 'top');
  assert.deepEqual(result.sizeTable, table);
});

test('사용자 수정값이 없으면 전체 실측표를 유지한다', () => {
  const result = buildComparisonTable(product, {
    selected_size: 'M',
    overrides: {},
  });

  assert.deepEqual(result.sizeTable, table);
});

test('사용자가 수정한 사이즈만 교체하고 나머지는 유지한다', () => {
  const result = buildComparisonTable(product, {
    selected_size: 'M',
    overrides: {
      measurementsSize: 'M',
      measurements: [{ name: '총장', value: 71 }],
    },
  });

  assert.deepEqual(
    result.sizeTable?.rows.map((row) => row.size),
    ['S', 'M', 'L'],
  );

  assert.deepEqual(
    result.sizeTable?.rows.map((row) => row.measurements[0].value),
    [67, 71, 73],
  );
});

test('사이즈 변경 시 이전 사이즈의 수정값을 사용하지 않는다', () => {
  const result = buildComparisonTable(product, {
    selected_size: 'L',
    overrides: {
      measurementsSize: 'M',
      measurements: [{ name: '총장', value: 71 }],
    },
  });

  assert.deepEqual(result.sizeTable, table);
});

test('사이즈 이름의 대소문자와 공백을 무시한다', () => {
  const result = buildComparisonTable(product, {
    selected_size: ' m ',
    overrides: {
      measurementsSize: 'M',
      measurements: [{ name: '총장', value: 71 }],
    },
  });

  assert.equal(result.sizeTable?.rows.length, 3);
  assert.equal(result.sizeTable?.rows[1].size, 'M');
  assert.equal(result.sizeTable?.rows[1].measurements[0].value, 71);
});

test('원본에 없는 사이즈는 새로운 행으로 추가한다', () => {
  const result = buildComparisonTable(product, {
    selected_size: 'XL',
    overrides: {
      measurementsSize: 'XL',
      measurements: [{ name: '총장', value: 76 }],
    },
  });

  assert.deepEqual(
    result.sizeTable?.rows.map((row) => row.size),
    ['S', 'M', 'L', 'XL'],
  );
});

test('원본 실측표가 없으면 사용자 입력값을 사용한다', () => {
  const result = buildComparisonTable(
    { ...product, size_table: null },
    {
      selected_size: 'M',
      overrides: {
        measurementsSize: 'M',
        measurements: [{ name: '총장', value: 71 }],
      },
    },
  );

  assert.deepEqual(result.sizeTable?.rows, [
    {
      size: 'M',
      measurements: [{ name: '총장', value: 71 }],
    },
  ]);
});

test('원본과 사용자 입력값이 모두 없으면 null을 반환한다', () => {
  const result = buildComparisonTable(
    { ...product, size_table: null },
    {
      selected_size: 'M',
      overrides: {},
    },
  );

  assert.equal(result.sizeTable, null);
});

test('상품 종류 변경 시 다른 종류의 실측표를 섞지 않는다', () => {
  const result = buildComparisonTable(product, {
    selected_size: 'M',
    overrides: {
      category: 'bottom',
      measurementsSize: 'M',
      measurements: [
        { name: '총장', value: 105 },
        { name: '허리단면', value: 38 },
      ],
    },
  });

  assert.equal(result.category, 'bottom');
  assert.equal(result.sizeTable?.rows.length, 1);
  assert.equal(result.sizeTable?.rows[0].measurements[0].value, 105);
});

test('사용자 수정값을 반영해도 상품 원본은 변경하지 않는다', () => {
  const before = JSON.stringify(product.size_table);

  buildComparisonTable(product, {
    selected_size: 'M',
    overrides: {
      measurementsSize: 'M',
      measurements: [{ name: '총장', value: 99 }],
    },
  });

  assert.equal(JSON.stringify(product.size_table), before);
});

test('상품 종류만 변경하면 기존 종류의 실측표를 사용하지 않는다', () => {
  const result = buildComparisonTable(product, {
    selected_size: 'M',
    overrides: {
      category: 'bottom',
    },
  });

  assert.equal(result.category, 'bottom');
  assert.equal(result.sizeTable, null);
});

test('종류를 모르던 상품에 종류만 채우면 쇼핑몰 실측표를 쓴다', () => {
  const result = buildComparisonTable(
    { ...product, category: 'other' },
    { selected_size: 'M', overrides: { category: 'top' } },
  );

  assert.equal(result.category, 'top');
  assert.deepEqual(result.sizeTable, product.size_table);
});

test('상품 종류 변경 시 이전 사이즈의 수정값을 사용하지 않는다', () => {
  const result = buildComparisonTable(product, {
    selected_size: 'L',
    overrides: {
      category: 'bottom',
      measurementsSize: 'M',
      measurements: [
        { name: '총장', value: 105 },
        { name: '허리단면', value: 38 },
      ],
    },
  });

  assert.equal(result.category, 'bottom');
  assert.equal(result.sizeTable, null);
});
