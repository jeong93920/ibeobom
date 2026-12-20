import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeMeasurementName,
  normalizeMeasurementValue,
  normalizeSizeTable,
} from './normalize.ts';

// 1. 측정 항목명 정규화

test('총길이를 length로 변환', () => {
  assert.equal(normalizeMeasurementName('총길이'), 'length');
});

test('어깨 너비를 shoulder로 변환', () => {
  assert.equal(normalizeMeasurementName('어깨 너비'), 'shoulder');
});

test('가슴둘레를 chest로 변환', () => {
  assert.equal(normalizeMeasurementName('가슴둘레'), 'chest');
});

test('엉덩이단면을 hip으로 변환', () => {
  assert.equal(normalizeMeasurementName('엉덩이단면'), 'hip');
});

test('지원하지 않는 항목은 null 반환', () => {
  assert.equal(normalizeMeasurementName('종아리단면'), null);
});

// 2. 실측값 정규화

test('가슴둘레 112cm를 단면 56cm로 변환', () => {
  assert.equal(normalizeMeasurementValue('chest', 112, 'circumference'), 56);
});

test('허리둘레 80cm를 단면 40cm로 변환', () => {
  assert.equal(normalizeMeasurementValue('waist', 80, 'circumference'), 40);
});

test('이미 단면인 수치는 유지', () => {
  assert.equal(normalizeMeasurementValue('chest', 56, 'flat'), 56);
});

test('총장은 그대로 유지', () => {
  assert.equal(normalizeMeasurementValue('length', 70), 70);
});

test('밑위는 그대로 유지', () => {
  assert.equal(normalizeMeasurementValue('rise', 28), 28);
});

test('측정 기준이 불명확한 너비는 변환 실패', () => {
  assert.equal(normalizeMeasurementValue('waist', 40), null);
});

test('음수 실측값은 변환 실패', () => {
  assert.equal(normalizeMeasurementValue('length', -10), null);
});

test('0은 변환 실패', () => {
  assert.equal(normalizeMeasurementValue('length', 0), null);
});

test('NaN은 변환 실패', () => {
  assert.equal(normalizeMeasurementValue('length', NaN), null);
});

// 3. 실제 무신사 상품 데이터 기반 테스트
// 상품 ID: 5371316
// 페이디드 커브드 치노 팬츠

test('무신사 하의 S 사이즈 정규화', () => {
  const result = normalizeSizeTable({
    category: 'bottom',
    unit: 'cm',
    rows: [
      {
        size: 'S',
        measurements: [
          { name: '총장', value: 105 },
          { name: '허리단면', value: 38.5 },
          { name: '엉덩이단면', value: 52 },
          { name: '허벅지단면', value: 36 },
          { name: '밑위', value: 32 },
          { name: '밑단단면', value: 24.5 },
        ],
      },
    ],
  });

  if (!result.success) {
    throw new Error(result.reason);
  }

  if (result.data.category !== 'bottom') {
    throw new Error('카테고리 불일치');
  }

  const size = result.data.sizes['S'];

  assert.equal(size.length, 105);
  assert.equal(size.waist, 38.5);
  assert.equal(size.hip, 52);
  assert.equal(size.thigh, 36);
  assert.equal(size.rise, 32);
  assert.equal(size.hem, 24.5);
});

// 4. 실제 29CM 상품 데이터 기반 테스트
// 상품 ID: 4384099
// Cinch-back washed pants

test('29CM 하의 M 사이즈 정규화', () => {
  const result = normalizeSizeTable({
    category: 'bottom',
    unit: 'cm',
    rows: [
      {
        size: 'M',
        measurements: [
          { name: '총장', value: 105 },
          { name: '허리단면', value: 36.5 },
          { name: '엉덩이단면', value: 53 },
          { name: '허벅지단면', value: 32 },
          { name: '밑위', value: 28 },
          { name: '종아리단면', value: 27 },
          { name: '밑단단면', value: 25.5 },
        ],
      },
    ],
  });

  if (!result.success) {
    throw new Error(result.reason);
  }

  if (result.data.category !== 'bottom') {
    throw new Error('카테고리 불일치');
  }

  const size = result.data.sizes['M'];

  assert.equal(size.length, 105);
  assert.equal(size.waist, 36.5);
  assert.equal(size.hip, 53);
  assert.equal(size.thigh, 32);
  assert.equal(size.rise, 28);
  assert.equal(size.hem, 25.5);
});

// 5. 전체 실측표 예외 처리

test('엉덩이단면이 없어도 정상 변환', () => {
  const result = normalizeSizeTable({
    category: 'bottom',
    unit: 'cm',
    rows: [
      {
        size: 'M',
        measurements: [
          { name: '총장', value: 100 },
          { name: '허리단면', value: 40 },
        ],
      },
    ],
  });

  assert.equal(result.success, true);

  if (result.success && result.data.category === 'bottom') {
    assert.equal(result.data.sizes['M'].hip, undefined);
  }
});

test('총장이 누락되면 변환 실패', () => {
  const result = normalizeSizeTable({
    category: 'top',
    unit: 'cm',
    rows: [
      {
        size: 'M',
        measurements: [{ name: '가슴단면', value: 56 }],
      },
    ],
  });

  assert.equal(result.success, false);
});

test('실측표가 비어 있으면 변환 실패', () => {
  const result = normalizeSizeTable({
    category: 'top',
    unit: 'cm',
    rows: [],
  });

  assert.equal(result.success, false);
});

test('변환 실패 시 원본 데이터 보존', () => {
  const raw = {
    source: 'test-product',
    originalText: '실측표 없음',
  };

  const result = normalizeSizeTable(
    {
      category: 'top',
      unit: 'cm',
      rows: [],
    },
    raw,
  );

  assert.equal(result.success, false);
  assert.equal(result.raw, raw);
});

test('측정 기준 충돌 시 변환 실패', () => {
  const result = normalizeSizeTable({
    category: 'top',
    unit: 'cm',
    rows: [
      {
        size: 'M',
        measurements: [
          { name: '총장', value: 70 },
          {
            name: '가슴둘레',
            value: 112,
            basis: 'flat',
          },
        ],
      },
    ],
  });

  assert.equal(result.success, false);
});

// 6. 테스트 결과 출력

// 중복 사이즈 이름 검사 (#14)

test('동일한 사이즈 이름이 중복되면 변환 실패', () => {
  const input = {
    category: 'top' as const,
    unit: 'cm' as const,
    rows: [
      {
        size: 'M',
        measurements: [{ name: '총장', value: 70 }],
      },
      {
        size: 'M',
        measurements: [{ name: '총장', value: 74 }],
      },
    ],
  };

  const result = normalizeSizeTable(input);

  assert.equal(result.success, false);
  assert.equal(result.raw, input);

  if (!result.success) {
    assert.equal(result.reason, '중복 사이즈: M');
  }
});

test('대소문자만 다른 사이즈도 중복으로 처리', () => {
  const input = {
    category: 'top' as const,
    unit: 'cm' as const,
    rows: [
      {
        size: 'M',
        measurements: [{ name: '총장', value: 70 }],
      },
      {
        size: 'm',
        measurements: [{ name: '총장', value: 74 }],
      },
    ],
  };

  const result = normalizeSizeTable(input);

  assert.equal(result.success, false);
  assert.equal(result.raw, input);

  if (!result.success) {
    assert.equal(result.reason, '중복 사이즈: m');
  }
});

test('공백만 다른 사이즈도 중복으로 처리', () => {
  const input = {
    category: 'top' as const,
    unit: 'cm' as const,
    rows: [
      {
        size: 'M',
        measurements: [{ name: '총장', value: 70 }],
      },
      {
        size: ' M ',
        measurements: [{ name: '총장', value: 74 }],
      },
    ],
  };

  const result = normalizeSizeTable(input);

  assert.equal(result.success, false);
  assert.equal(result.raw, input);

  if (!result.success) {
    assert.equal(result.reason, '중복 사이즈: M');
  }
});

test('서로 다른 사이즈는 정상적으로 변환', () => {
  const input = {
    category: 'top' as const,
    unit: 'cm' as const,
    rows: [
      {
        size: 'M',
        measurements: [{ name: '총장', value: 70 }],
      },
      {
        size: 'L',
        measurements: [{ name: '총장', value: 74 }],
      },
    ],
  };

  const result = normalizeSizeTable(input);

  assert.equal(result.success, true);

  if (result.success) {
    assert.equal(result.data.sizes.M.length, 70);
    assert.equal(result.data.sizes.L.length, 74);
  }
});

test('단면인지 안 적힌 항목만 빼고 나머지 실측은 쓴다', () => {
  const result = normalizeSizeTable({
    category: 'top',
    unit: 'cm',
    rows: [
      {
        size: 'M',
        measurements: [
          { name: '총장', value: 70 },
          { name: '어깨너비', value: 48 },
          { name: '가슴', value: 55 },
        ],
      },
    ],
  });

  assert.equal(result.success, true);
  if (!result.success) return;
  assert.deepEqual({ ...result.data.sizes.M }, { length: 70, shoulder: 48 });
});
