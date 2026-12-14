import { test } from 'node:test';
import assert from 'node:assert/strict';

import { calculateGarmentPlacement } from './placement.ts';
import type { GarmentPlacementInput } from './placement.ts';
import type { SizeTable } from '../../shared/size-types.ts';


// 소수점 계산 오차를 고려한 비교
function assertNear(
  actual: number,
  expected: number,
): void {
  if (
    !Number.isFinite(actual) ||
    Math.abs(actual - expected) > 0.000001
  ) {
    throw new Error(
      `Expected ${expected}, received ${actual}`,
    );
  }
}

// 가상 마네킹 좌표 (cm)
const mannequin = {
  centerXCm: 90,
  shoulderYCm: 30,
  waistYCm: 90,
};

// 가상 상의 실측표
const topSizeTable: SizeTable = {
  category: "top",
  unit: "cm",
  sizes: {
    M: {
      length: 70,
      shoulder: 48,
      chest: 56,
      sleeve: 60,
    },
    L: {
      length: 74,
      shoulder: 50,
      chest: 58,
      sleeve: 62,
    },
  },
};

// 29CM Cinch-back washed pants 실측 데이터
// 상품 ID: 4384099
const bottomSizeTable: SizeTable = {
  category: "bottom",
  unit: "cm",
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
};

// 기본 상의 테스트 입력값
const topInput: GarmentPlacementInput = {
  category: "top",
  sizeTable: topSizeTable,
  selectedSize: "M",
  imageWidth: 1200,
  imageHeight: 1000,
  mannequin,
};

// 1. 상의 크기 및 위치 계산

test("상의 세로 크기는 실측 총장과 일치", () => {
  const result = calculateGarmentPlacement(topInput);
  assert.equal(result.heightCm, 70);
});

test("상의 가로 크기는 이미지 비율 유지", () => {
  const result = calculateGarmentPlacement(topInput);
  assertNear(result.widthCm, 84);
});

test("상의 가로 위치는 마네킹 중심 기준", () => {
  const result = calculateGarmentPlacement(topInput);
  assertNear(result.xCm, 48);
});

test("상의 세로 위치는 어깨선 기준", () => {
  const result = calculateGarmentPlacement(topInput);
  assert.equal(result.yCm, 30);
});

test("실측표가 있으면 기본 크기 미사용", () => {
  const result = calculateGarmentPlacement(topInput);
  assert.equal(result.usedFallback, false);
});

// 2. 사이즈 변경

test("L 사이즈 변경 시 세로 크기 변경", () => {
  const result = calculateGarmentPlacement({
    ...topInput,
    selectedSize: "L",
  });

  assert.equal(result.heightCm, 74);
});

test("L 사이즈 변경 시 가로 크기 변경", () => {
  const result = calculateGarmentPlacement({
    ...topInput,
    selectedSize: "L",
  });

  assertNear(result.widthCm, 88.8);
});

test("사이즈 변경 시 가로 위치 재계산", () => {
  const result = calculateGarmentPlacement({
    ...topInput,
    selectedSize: "L",
  });

  assertNear(result.xCm, 45.6);
});

// 3. 실제 상품 실측값 기반 하의 테스트

test("29CM 하의 M 사이즈 크기 및 위치 계산", () => {
  const result = calculateGarmentPlacement({
    category: "bottom",
    sizeTable: bottomSizeTable,
    selectedSize: "M",
    imageWidth: 400,
    imageHeight: 1000,
    mannequin,
  });

  assert.equal(result.heightCm, 105);
  assertNear(result.widthCm, 42);
  assertNear(result.xCm, 69);
  assert.equal(result.yCm, 90);
  assert.equal(result.usedFallback, false);
});

// 4. 기본 크기 적용

test("상의 실측표 누락 시 기본 총장 적용", () => {
  const result = calculateGarmentPlacement({
    ...topInput,
    sizeTable: null,
  });

  assert.equal(result.heightCm, 65);
  assertNear(result.widthCm, 78);
  assert.equal(result.usedFallback, true);
});

test("하의 실측표 누락 시 기본 총장 적용", () => {
  const result = calculateGarmentPlacement({
    category: "bottom",
    selectedSize: "M",
    imageWidth: 400,
    imageHeight: 1000,
    mannequin,
  });

  assert.equal(result.heightCm, 100);
  assertNear(result.widthCm, 40);
  assert.equal(result.yCm, 90);
  assert.equal(result.usedFallback, true);
});

test("아우터 실측표 누락 시 기본 총장 적용", () => {
  const result = calculateGarmentPlacement({
    category: "outer",
    selectedSize: "M",
    imageWidth: 1200,
    imageHeight: 1000,
    mannequin,
  });

  assert.equal(result.heightCm, 75);
  assert.equal(result.yCm, 30);
  assert.equal(result.usedFallback, true);
});

test("존재하지 않는 사이즈 선택 시 기본값 적용", () => {
  const result = calculateGarmentPlacement({
    ...topInput,
    selectedSize: "XXL",
  });

  assert.equal(result.heightCm, 65);
  assert.equal(result.usedFallback, true);
});

// 5. 잘못된 입력값 처리

test("이미지 가로 크기가 0이면 오류 발생", () => {
  assert.throws(() =>
    calculateGarmentPlacement({
      ...topInput,
      imageWidth: 0,
    }),
  );
});

test("이미지 세로 크기가 음수이면 오류 발생", () => {
  assert.throws(() =>
    calculateGarmentPlacement({
      ...topInput,
      imageHeight: -100,
    }),
  );
});

test("이미지 크기가 NaN이면 오류 발생", () => {
  assert.throws(() =>
    calculateGarmentPlacement({
      ...topInput,
      imageWidth: NaN,
    }),
  );
});

test("잘못된 마네킹 좌표는 오류 발생", () => {
  assert.throws(() =>
    calculateGarmentPlacement({
      ...topInput,
      mannequin: {
        ...mannequin,
        centerXCm: NaN,
      },
    }),
  );
});

test("의류와 실측표 종류 불일치 시 오류 발생", () => {
  assert.throws(() =>
    calculateGarmentPlacement({
      ...topInput,
      category: "bottom",
    }),
  );
});

// 사이즈 이름 비교 규칙 검증 (#14)

test('소문자 m으로 선택해도 M 실측값 사용', () => {
  const result = calculateGarmentPlacement({
    ...topInput,
    selectedSize: 'm',
  });

  assert.equal(result.heightCm, 70);
  assert.equal(result.usedFallback, false);
});

test('공백이 포함된 M 사이즈도 정상 조회', () => {
  const result = calculateGarmentPlacement({
    ...topInput,
    selectedSize: ' M ',
  });

  assert.equal(result.heightCm, 70);
  assert.equal(result.usedFallback, false);
});

test('소문자와 공백이 포함된 L 사이즈도 정상 조회', () => {
  const result = calculateGarmentPlacement({
    ...topInput,
    selectedSize: ' l ',
  });

  assert.equal(result.heightCm, 74);
  assert.equal(result.usedFallback, false);
});

