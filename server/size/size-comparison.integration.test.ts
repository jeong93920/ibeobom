import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildComparisonTable } from './comparison-table.ts';
import { normalizeSizeTable } from './normalize.ts';
import { compareSizes } from './compare.ts';
import { buildFallbackExplanation } from './explain.ts';

import type { RawSizeTable } from '../parser/types.ts';

const sizeTable: RawSizeTable = {
  unit: 'cm',
  rows: [
    {
      size: 'M',
      measurements: [
        { name: '총장', value: 70 },
        { name: '가슴둘레', value: 112 },
      ],
    },
    {
      size: 'L',
      measurements: [
        { name: '총장', value: 74 },
        { name: '가슴둘레', value: 120 },
      ],
    },
  ],
};

const product = {
  name: '테스트 티셔츠',
  brand: '테스트 브랜드',
  category: 'top' as const,
  images: [],
  size_table: sizeTable,
  info_status: 'ready' as const,
};

const reference = {
  category: 'top' as const,
  measurements: { length: 70, chest: 56 },
};

test('원본 실측표 정규화부터 추천과 설명까지 정상적으로 연결된다', () => {
  const effective = buildComparisonTable(product);

  assert.ok(effective.sizeTable);

  const normalized = normalizeSizeTable({
    ...effective.sizeTable,
    category: 'top',
  });

  assert.ok(normalized.success);

  const result = compareSizes(normalized.data, reference);

  assert.equal(result.recommendedSize, 'M');
  assert.equal(result.comparisons[0].score, 0);
  assert.ok(buildFallbackExplanation(result).includes('M 사이즈'));
});

test('사용자 수정 실측값이 최종 추천 사이즈에 반영된다', () => {
  const effective = buildComparisonTable(product, {
    selected_size: 'M',
    overrides: {
      measurementsSize: 'M',
      measurements: [
        { name: '총장', value: 90 },
        { name: '가슴단면', value: 75 },
      ],
    },
  });

  assert.ok(effective.sizeTable);

  const normalized = normalizeSizeTable({
    ...effective.sizeTable,
    category: 'top',
  });

  assert.ok(normalized.success);

  const result = compareSizes(normalized.data, reference);

  assert.equal(result.recommendedSize, 'L');
  assert.ok(buildFallbackExplanation(result).includes('L 사이즈'));
});

test('핵심 실측 항목이 누락되면 추천과 설명에서 이를 반영한다', () => {
  const effective = buildComparisonTable(product, {
    selected_size: 'M',
    overrides: {
      measurementsSize: 'M',
      measurements: [{ name: '총장', value: 70 }],
    },
  });

  assert.ok(effective.sizeTable);

  const normalized = normalizeSizeTable({
    ...effective.sizeTable,
    category: 'top',
  });

  assert.ok(normalized.success);

  const result = compareSizes(normalized.data, reference);

  assert.equal(result.recommendedSize, null);
  assert.deepEqual(result.recommendedSizes, []);
  assert.ok(buildFallbackExplanation(result).includes('추천하기 어려워요'));
});
