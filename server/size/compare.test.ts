import { test } from 'node:test';
import assert from 'node:assert/strict';

import { compareSizes, type ComparisonSizeTable } from './compare.ts';

const reference = {
  category: 'top' as const,
  measurements: {
    length: 70,
    shoulder: 48,
    chest: 56,
    sleeve: 60,
  },
};

const sizeTable: ComparisonSizeTable = {
  category: 'top',
  unit: 'cm',
  sizes: {
    M: { length: 71, shoulder: 49, chest: 56, sleeve: 61 },
    L: { length: 74, shoulder: 51, chest: 60, sleeve: 62 },
  },
};

test('기준 옷과 상품의 실측 차이를 정확하게 계산한다', () => {
  const result = compareSizes(sizeTable, reference);

  assert.deepEqual(
    result.comparisons[0].differences.map((d) => d.differenceCm),
    [1, 1, 0, 1],
  );
});

test('실측 차이의 절대값 평균을 추천 점수로 사용한다', () => {
  const result = compareSizes(sizeTable, reference);

  assert.equal(result.comparisons[0].score, 0.75);
  assert.equal(result.comparisons[1].score, 3.25);
});

test('기준 옷과 가장 가까운 사이즈를 추천한다', () => {
  const result = compareSizes(sizeTable, reference);

  assert.equal(result.recommendedSize, 'M');
  assert.deepEqual(result.recommendedSizes, ['M']);
});

test('기준 옷보다 작은 실측값은 음수로 표시한다', () => {
  const result = compareSizes(
    {
      category: 'top',
      unit: 'cm',
      sizes: {
        S: { length: 67, chest: 54 },
      },
    },
    reference,
  );

  assert.equal(result.comparisons[0].differences[0].differenceCm, -3);
  assert.equal(result.comparisons[0].differences[1].differenceCm, -2);
});

test('기준 옷과 실측값이 완전히 같으면 점수는 0이다', () => {
  const result = compareSizes(
    {
      category: 'top',
      unit: 'cm',
      sizes: {
        M: reference.measurements,
      },
    },
    reference,
  );

  assert.equal(result.comparisons[0].score, 0);
});

test('누락된 실측 항목을 0으로 처리하지 않는다', () => {
  const result = compareSizes(
    {
      category: 'top',
      unit: 'cm',
      sizes: {
        M: { length: 71 },
      },
    },
    reference,
  );

  assert.equal(result.comparisons[0].differences.length, 1);
  assert.deepEqual(result.comparedFields, ['length']);
});

test('모든 후보 사이즈의 공통 항목으로 추천 점수를 계산한다', () => {
  const result = compareSizes(
    {
      category: 'top',
      unit: 'cm',
      sizes: {
        M: { length: 71, chest: 57, shoulder: 49 },
        L: { length: 73, chest: 59 },
      },
    },
    reference,
  );

  assert.deepEqual(result.comparedFields, ['length', 'chest']);
  assert.equal(result.comparisons[0].score, 1);
  assert.equal(result.comparisons[1].score, 3);
});

test('동점인 경우 공동 추천 사이즈를 반환한다', () => {
  const result = compareSizes(
    {
      category: 'top',
      unit: 'cm',
      sizes: {
        M: { length: 69, chest: 56 },
        L: { length: 71, chest: 56 },
      },
    },
    reference,
  );

  assert.deepEqual(result.recommendedSizes, ['M', 'L']);
  assert.equal(result.recommendedSize, 'M');
});

test('비교 가능한 실측값이 없으면 추천하지 않는다', () => {
  const result = compareSizes(
    {
      category: 'top',
      unit: 'cm',
      sizes: {
        M: {},
      },
    },
    reference,
  );

  assert.equal(result.recommendedSize, null);
  assert.equal(result.comparisons[0].score, null);
  assert.deepEqual(result.recommendedSizes, []);
});

test('사이즈 목록이 비어 있으면 추천하지 않는다', () => {
  const result = compareSizes(
    {
      category: 'top',
      unit: 'cm',
      sizes: {},
    },
    reference,
  );

  assert.equal(result.recommendedSize, null);
  assert.deepEqual(result.comparisons, []);
});

test('잘못된 실측값은 비교에서 제외한다', () => {
  const result = compareSizes(
    {
      category: 'top',
      unit: 'cm',
      sizes: {
        M: {
          length: 71,
          shoulder: -1,
          chest: NaN,
          sleeve: Infinity,
        },
      },
    },
    reference,
  );

  assert.deepEqual(result.comparedFields, ['length']);
  assert.equal(result.comparisons[0].differences.length, 1);
});

test('상의 상품과 하의 기준 옷은 비교하지 않는다', () => {
  assert.throws(
    () =>
      compareSizes(sizeTable, {
        category: 'bottom',
        measurements: { length: 105 },
      }),
    /종류가 일치하지/,
  );
});

test('아우터는 상의 기준 옷과 비교한다', () => {
  const result = compareSizes({ ...sizeTable, category: 'outer' }, reference);

  assert.equal(result.recommendedSize, 'M');
});

test('하의의 실측 차이를 정확하게 계산한다', () => {
  const result = compareSizes(
    {
      category: 'bottom',
      unit: 'cm',
      sizes: {
        M: {
          length: 105,
          waist: 38,
          hip: 52,
          thigh: 34,
          rise: 30,
          hem: 24,
        },
      },
    },
    {
      category: 'bottom',
      measurements: {
        length: 103,
        waist: 38,
        hip: 51,
        thigh: 33,
        rise: 29,
        hem: 25,
      },
    },
  );

  assert.deepEqual(
    result.comparisons[0].differences.map((d) => d.differenceCm),
    [2, 0, 1, 1, 1, -1],
  );

  assert.equal(result.recommendedSize, 'M');
});

test('소수점 실측 차이도 정확하게 처리한다', () => {
  const result = compareSizes(
    {
      category: 'top',
      unit: 'cm',
      sizes: {
        M: { length: 70.3 },
      },
    },
    reference,
  );

  assert.equal(result.comparisons[0].differences[0].differenceCm, 0.3);
});

// 실제 상품 조사 데이터 기반 테스트 (#5, #16)
// 출처: docs/size-data-research.md (2026-12-11)
// 기준 옷 실측값은 검증을 위한 가상 데이터

// 29CM Cinch-back washed pants
// https://www.29cm.co.kr/products/4384099
test('29CM Cinch-back 팬츠 실제 실측값 비교', () => {
  const result = compareSizes(
    {
      category: 'bottom',
      unit: 'cm',
      sizes: {
        M: {
          length: 105,
          waist: 36.5,
          hip: 53,
          thigh: 32,
          rise: 28,
          hem: 25.5,
        },
      },
    },
    {
      category: 'bottom',
      measurements: {
        length: 103,
        waist: 38,
        hip: 52,
        thigh: 33,
        rise: 29,
        hem: 25,
      },
    },
  );

  assert.deepEqual(
    result.comparisons[0].differences.map((d) => d.differenceCm),
    [2, -1.5, 1, -1, -1, 0.5],
  );

  assert.equal(result.recommendedSize, 'M');
});

// 29CM Calf Shirring Denim Pants
// https://www.29cm.co.kr/products/3503925
test('29CM Calf Shirring 팬츠의 누락된 엉덩이단면 처리', () => {
  const result = compareSizes(
    {
      category: 'bottom',
      unit: 'cm',
      sizes: {
        M: {
          length: 106,
          waist: 39.5,
          thigh: 34,
          rise: 31.5,
          hem: 27.5,
        },
      },
    },
    {
      category: 'bottom',
      measurements: {
        length: 103,
        waist: 38,
        hip: 52,
        thigh: 33,
        rise: 29,
        hem: 25,
      },
    },
  );

  assert.deepEqual(
    result.comparisons[0].differences.map((d) => d.differenceCm),
    [3, 1.5, 1, 2.5, 2.5],
  );

  assert.equal(result.comparedFields.includes('hip'), false);
  assert.equal(result.recommendedSize, 'M');
});

// 29CM SUMMER LONG SLEEVE
// https://www.29cm.co.kr/products/3931115
// 조사 문서에 사이즈명이 없어 테스트용 식별자를 사용
test('29CM SUMMER LONG SLEEVE 실제 실측값 비교', () => {
  const result = compareSizes(
    {
      category: 'top',
      unit: 'cm',
      sizes: {
        sample: {
          length: 68,
          shoulder: 48.5,
          chest: 56,
          sleeve: 58,
        },
      },
    },
    {
      category: 'top',
      measurements: {
        length: 70,
        shoulder: 48,
        chest: 56,
        sleeve: 60,
      },
    },
  );

  assert.deepEqual(
    result.comparisons[0].differences.map((d) => d.differenceCm),
    [-2, 0.5, 0, -2],
  );
});

test('상의 상품에 가슴단면이 없으면 추천하지 않는다', () => {
  const result = compareSizes(
    {
      category: 'top',
      unit: 'cm',
      sizes: { M: { length: 71 } },
    },
    reference,
  );

  assert.equal(result.recommendedSize, null);
  assert.deepEqual(result.recommendedSizes, []);
  assert.equal(result.comparisons[0].score, null);
  assert.equal(result.comparisons[0].differences.length, 1);
});

test('기준 옷에 가슴단면이 없으면 추천하지 않는다', () => {
  const result = compareSizes(sizeTable, {
    category: 'top',
    measurements: { length: 70 },
  });

  assert.equal(result.recommendedSize, null);
  assert.equal(result.comparisons[0].score, null);
});

test('일부 후보 사이즈에 가슴단면이 없으면 추천을 보류한다', () => {
  const result = compareSizes(
    {
      category: 'top',
      unit: 'cm',
      sizes: {
        M: { length: 71, chest: 56 },
        L: { length: 73 },
      },
    },
    reference,
  );

  assert.equal(result.recommendedSize, null);
  assert.deepEqual(result.recommendedSizes, []);
});

test('하의에 허리단면이 없으면 추천하지 않는다', () => {
  const result = compareSizes(
    {
      category: 'bottom',
      unit: 'cm',
      sizes: { M: { length: 105 } },
    },
    {
      category: 'bottom',
      measurements: { length: 103, waist: 38 },
    },
  );

  assert.equal(result.recommendedSize, null);
  assert.equal(result.comparisons[0].score, null);
  assert.equal(result.comparisons[0].differences.length, 1);
});

test('아우터에 가슴단면이 없으면 추천하지 않는다', () => {
  const result = compareSizes(
    {
      category: 'outer',
      unit: 'cm',
      sizes: { M: { length: 75 } },
    },
    reference,
  );

  assert.equal(result.recommendedSize, null);
});
