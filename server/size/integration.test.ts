import { test } from 'node:test';
import assert from 'node:assert/strict';

import { effectiveItem } from '../../shared/effective-item.ts';
import type { RawSizeTable } from '../parser/types.ts';
import { normalizeSizeTable } from './normalize.ts';
import { calculateGarmentPlacement } from './placement.ts';

// A 담당자의 원본 실측표 규격을 따른 가상 상품 데이터
const rawTable: RawSizeTable = {
  unit: 'cm',
  rows: [
    {
      size: 'M',
      measurements: [
        { name: '총장', value: 70 },
        { name: '가슴둘레', value: 112, basis: 'circumference' },
        { name: '어깨너비', value: 48 },
      ],
    },
    {
      size: 'L',
      measurements: [
        { name: '총장', value: 74 },
        { name: '가슴단면', value: 58, basis: 'flat' },
        { name: '어깨너비', value: 50 },
      ],
    },
  ],
};

const product = {
  name: '테스트용 반팔 티셔츠',
  brand: '테스트 브랜드',
  category: 'top' as const,
  images: ['https://example.com/shirt.jpg'],
  size_table: rawTable,
  info_status: 'ready' as const,
};

// 가상 마네킹 좌표
const mannequin = {
  centerXCm: 90,
  shoulderYCm: 30,
  waistYCm: 90,
};

// 1. 쇼핑몰 원본 실측표 → 공통 상품 정보 → 정규화
test('원본 실측표가 공통 형식으로 정상 변환된다', () => {
  const item = effectiveItem(
    { selected_size: 'M', overrides: {} },
    product,
  );

  assert.equal(item.category, 'top');
  assert.ok(item.sizeTable);

  const result = normalizeSizeTable(
    { ...item.sizeTable, category: 'top' },
    item.sizeTable,
  );

  assert.ok(result.success);
  assert.equal(result.data.category, 'top');
  assert.equal(result.data.sizes.M.length, 70);
  assert.equal(result.data.sizes.M.chest, 56);
  assert.equal(result.data.sizes.L.length, 74);
  assert.equal(result.raw, rawTable);
});

// 2. 원본 실측표 → 정규화 → 배치 계산
test('정규화된 실측표로 옷의 크기와 위치를 계산한다', () => {
  const item = effectiveItem(
    { selected_size: ' m ', overrides: {} },
    product,
  );

  assert.ok(item.sizeTable);

  const normalized = normalizeSizeTable({
    ...item.sizeTable,
    category: 'top',
  });

  assert.ok(normalized.success);

  const placement = calculateGarmentPlacement({
    category: 'top',
    sizeTable: normalized.data,
    selectedSize: item.selectedSize,
    imageWidth: 1200,
    imageHeight: 1000,
    mannequin,
  });

  assert.equal(placement.heightCm, 70);
  assert.equal(placement.widthCm, 84);
  assert.equal(placement.xCm, 48);
  assert.equal(placement.yCm, 30);
  assert.equal(placement.usedFallback, false);
});

// 3. 사용자가 수정한 실측값 우선 적용
test('사용자가 수정한 실측값이 배치 계산에 반영된다', () => {
  const item = effectiveItem(
    {
      selected_size: 'M',
      overrides: {
        measurementsSize: 'M',
        measurements: [
          { name: '총장', value: 80 },
          { name: '가슴단면', value: 60, basis: 'flat' },
        ],
      },
    },
    product,
  );

  assert.ok(item.sizeTable);

  const normalized = normalizeSizeTable({
    ...item.sizeTable,
    category: 'top',
  });

  assert.ok(normalized.success);
  assert.equal(normalized.data.sizes.M.length, 80);

  const placement = calculateGarmentPlacement({
    category: 'top',
    sizeTable: normalized.data,
    selectedSize: item.selectedSize,
    imageWidth: 1200,
    imageHeight: 1000,
    mannequin,
  });

  assert.equal(placement.heightCm, 80);
  assert.equal(placement.usedFallback, false);

  // 쇼핑몰 원본 데이터가 변경되지 않았는지 확인
  assert.equal(rawTable.rows[0].measurements[0].value, 70);
});

// 4. 사이즈 변경 시 이전 수정값을 사용하지 않음
test('사이즈를 변경하면 해당 사이즈의 원본 실측값을 사용한다', () => {
  const item = effectiveItem(
    {
      selected_size: 'L',
      overrides: {
        measurementsSize: 'M',
        measurements: [{ name: '총장', value: 80 }],
      },
    },
    product,
  );

  assert.ok(item.sizeTable);

  const normalized = normalizeSizeTable({
    ...item.sizeTable,
    category: 'top',
  });

  assert.ok(normalized.success);

  const placement = calculateGarmentPlacement({
    category: 'top',
    sizeTable: normalized.data,
    selectedSize: item.selectedSize,
    imageWidth: 1200,
    imageHeight: 1000,
    mannequin,
  });

  assert.equal(placement.heightCm, 74);
  assert.equal(placement.usedFallback, false);
});

// 5. 원본 실측표가 없는 경우
test('실측표가 없으면 배치 계산에서 기본 크기를 사용한다', () => {
  const item = effectiveItem(
    { selected_size: 'M', overrides: {} },
    { ...product, size_table: null },
  );

  assert.equal(item.sizeTable, null);
  assert.ok(item.needsFix.includes('measurements'));

  const placement = calculateGarmentPlacement({
    category: 'top',
    sizeTable: null,
    selectedSize: item.selectedSize,
    imageWidth: 1200,
    imageHeight: 1000,
    mannequin,
  });

  assert.equal(placement.heightCm, 65);
  assert.equal(placement.usedFallback, true);
});

// 6. 잘못된 원본 실측표 처리
test('잘못된 실측표는 변환에 실패하고 원본을 보존한다', () => {
  const invalidTable: RawSizeTable = {
    unit: 'cm',
    rows: [
      {
        size: 'M',
        measurements: [
          { name: '가슴단면', value: 56, basis: 'flat' },
        ],
      },
    ],
  };

  const item = effectiveItem(
    { selected_size: 'M', overrides: {} },
    { ...product, size_table: invalidTable },
  );

  assert.ok(item.sizeTable);

  const normalized = normalizeSizeTable(
    { ...item.sizeTable, category: 'top' },
    item.sizeTable,
  );

  assert.equal(normalized.success, false);
  assert.equal(normalized.raw, invalidTable);

  if (!normalized.success) {
    assert.equal(normalized.reason, '총장 누락: M');
  }
});