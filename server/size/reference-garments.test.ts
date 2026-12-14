import { test } from 'node:test';
import assert from 'node:assert/strict';

import { parseReferenceGarmentRequest, ReferenceGarmentError } from './reference-garments.ts';

test('상의 기준 옷 실측값을 정상적으로 처리한다', () => {
  const result = parseReferenceGarmentRequest({
    category: 'top',
    measurements: {
      length: 70,
      shoulder: 48,
      chest: 56,
      sleeve: 23,
    },
  });

  assert.deepEqual(result, {
    category: 'top',
    measurements: {
      length: 70,
      shoulder: 48,
      chest: 56,
      sleeve: 23,
    },
    source: 'manual',
  });
});

test('하의 기준 옷 실측값을 정상적으로 처리한다', () => {
  const result = parseReferenceGarmentRequest({
    category: 'bottom',
    measurements: {
      length: 105,
      waist: 38,
      hip: 52,
      thigh: 34,
      rise: 30,
      hem: 24,
    },
  });

  assert.equal(result.category, 'bottom');
  assert.equal(result.measurements.waist, 38);
  assert.equal(result.measurements.length, 105);
  assert.equal(result.source, 'manual');
});

test('총장만 입력해도 정상적으로 처리한다', () => {
  const result = parseReferenceGarmentRequest({
    category: 'top',
    measurements: { length: 70 },
  });

  assert.deepEqual(result.measurements, { length: 70 });
});

test('실측값을 소수점 첫째 자리까지 저장한다', () => {
  const result = parseReferenceGarmentRequest({
    category: 'top',
    measurements: { length: 70.36 },
  });

  assert.equal(result.measurements.length, 70.4);
});

test('총장이 누락되면 오류가 발생한다', () => {
  assert.throws(
    () =>
      parseReferenceGarmentRequest({
        category: 'top',
        measurements: { chest: 56 },
      }),
    ReferenceGarmentError,
  );
});

test('지원하지 않는 의류 종류는 거부한다', () => {
  assert.throws(
    () =>
      parseReferenceGarmentRequest({
        category: 'outer',
        measurements: { length: 75 },
      }),
    ReferenceGarmentError,
  );
});

test('상의에 하의 실측 항목을 입력하면 거부한다', () => {
  assert.throws(
    () =>
      parseReferenceGarmentRequest({
        category: 'top',
        measurements: { length: 70, waist: 38 },
      }),
    ReferenceGarmentError,
  );
});

test('하의에 상의 실측 항목을 입력하면 거부한다', () => {
  assert.throws(
    () =>
      parseReferenceGarmentRequest({
        category: 'bottom',
        measurements: { length: 105, chest: 56 },
      }),
    ReferenceGarmentError,
  );
});

test('잘못된 실측값을 거부한다', () => {
  const invalidValues = [0, -10, 301, NaN, Infinity, '70', null, undefined, 0.01];

  for (const value of invalidValues) {
    assert.throws(
      () =>
        parseReferenceGarmentRequest({
          category: 'top',
          measurements: { length: value },
        }),
      ReferenceGarmentError,
    );
  }
});

test('최대 허용 실측값 300cm는 정상 처리한다', () => {
  const result = parseReferenceGarmentRequest({
    category: 'bottom',
    measurements: { length: 300 },
  });

  assert.equal(result.measurements.length, 300);
});

test('잘못된 요청 본문 형식을 거부한다', () => {
  for (const body of [null, undefined, [], 'invalid', 123]) {
    assert.throws(() => parseReferenceGarmentRequest(body), ReferenceGarmentError);
  }
});

test('실측값이 객체가 아니면 거부한다', () => {
  assert.throws(
    () =>
      parseReferenceGarmentRequest({
        category: 'top',
        measurements: [],
      }),
    ReferenceGarmentError,
  );
});

test('사용자가 임의로 user_id를 지정하면 거부한다', () => {
  assert.throws(
    () =>
      parseReferenceGarmentRequest({
        user_id: 'another-user',
        category: 'top',
        measurements: { length: 70 },
      }),
    ReferenceGarmentError,
  );
});

test('사용자가 임의로 등록 출처를 지정하면 거부한다', () => {
  assert.throws(
    () =>
      parseReferenceGarmentRequest({
        category: 'top',
        measurements: { length: 70 },
        source: 'musinsa',
      }),
    ReferenceGarmentError,
  );
});

test('상의에 하의 항목을 입력하면 해당 항목명을 안내한다', () => {
  assert.throws(
    () =>
      parseReferenceGarmentRequest({
        category: 'top',
        measurements: { length: 70, waist: 38 },
      }),
    {
      name: 'ReferenceGarmentError',
      message: '옷 종류에 맞지 않는 실측 항목이에요: 허리단면',
    },
  );
});

test('하의에 상의 항목을 입력하면 해당 항목명을 안내한다', () => {
  assert.throws(
    () =>
      parseReferenceGarmentRequest({
        category: 'bottom',
        measurements: { length: 105, shoulder: 48 },
      }),
    {
      name: 'ReferenceGarmentError',
      message: '옷 종류에 맞지 않는 실측 항목이에요: 어깨너비',
    },
  );
});

test('지원하지 않는 실측 항목은 원래 항목명을 안내한다', () => {
  assert.throws(
    () =>
      parseReferenceGarmentRequest({
        category: 'top',
        measurements: { length: 70, height: 175 },
      }),
    {
      name: 'ReferenceGarmentError',
      message: '옷 종류에 맞지 않는 실측 항목이에요: height',
    },
  );
});
