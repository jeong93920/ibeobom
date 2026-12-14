// 키, 몸무게, 체형으로 마네킹 치수를 만든다.
// 좌표는 전부 cm. 가운데가 x = 0, 정수리가 y = 0.
// 시제품(fitting/prototype/mannequin.js)에서 확인한 비율을 그대로 옮김.

export type BodyType = 'slim' | 'normal' | 'chubby';

export interface BodyInput {
  heightCm: number;
  weightKg: number;
  bodyType?: BodyType;
  // 아는 사람만 넣는 세부 치수 (F-03)
  shoulderCm?: number; // 어깨너비
  waistCircumferenceCm?: number; // 허리둘레
}

export interface Body {
  heightCm: number;
  factor: number; // 체형·몸무게에 따른 폭 배율 (보통 체형, BMI 22 = 1)
  headHeight: number;
  headWidth: number;
  neckWidth: number;
  // 세로 기준선 (정수리에서 아래로, cm)
  neckY: number;
  shoulderY: number;
  chestY: number;
  waistY: number;
  pantsWaistY: number;
  hipY: number;
  crotchY: number;
  kneeY: number;
  ankleY: number;
  // 가로 폭 (전체 폭, cm)
  shoulderWidth: number;
  chestWidth: number;
  waistWidth: number;
  hipWidth: number;
  legX: number; // 다리 중심이 가운데에서 떨어진 거리
}

// PR #48(server/size/placement.ts)의 MannequinGeometry와 같은 모양.
// C의 calculateGarmentPlacement에 그대로 넘긴다.
export interface MannequinGeometry {
  centerXCm: number;
  shoulderYCm: number; // 상의·아우터 이미지 윗변이 올 위치
  waistYCm: number; // 하의 이미지 윗변이 올 위치
}

const BODY_TYPE_FACTOR: Record<BodyType, number> = { slim: 0.93, normal: 1, chubby: 1.1 };

// 상의 목 부분은 어깨선보다 조금 위로 올라온다 (시제품에서 맞춰 본 값)
export const COLLAR_ABOVE_SHOULDER_CM = 3;

export const HEIGHT_RANGE = { min: 140, max: 200 };
export const WEIGHT_RANGE = { min: 35, max: 130 };
// 세부 치수는 잘못 넣으면 마네킹 모양이 크게 깨져서 범위를 둔다
export const SHOULDER_RANGE = { min: 30, max: 60 };
export const WAIST_CIRCUMFERENCE_RANGE = { min: 50, max: 140 };

export function makeBody(input: BodyInput): Body {
  const { heightCm: H, weightKg, bodyType = 'normal', shoulderCm, waistCircumferenceCm } = input;
  if (!(H >= HEIGHT_RANGE.min && H <= HEIGHT_RANGE.max)) {
    throw new Error(`키는 ${HEIGHT_RANGE.min}~${HEIGHT_RANGE.max}cm 사이여야 합니다`);
  }
  if (!(weightKg >= WEIGHT_RANGE.min && weightKg <= WEIGHT_RANGE.max)) {
    throw new Error(`몸무게는 ${WEIGHT_RANGE.min}~${WEIGHT_RANGE.max}kg 사이여야 합니다`);
  }
  if (!(bodyType in BODY_TYPE_FACTOR)) {
    throw new Error(`체형은 slim, normal, chubby 중 하나여야 합니다`);
  }
  if (shoulderCm && !(shoulderCm >= SHOULDER_RANGE.min && shoulderCm <= SHOULDER_RANGE.max)) {
    throw new Error(`어깨너비는 ${SHOULDER_RANGE.min}~${SHOULDER_RANGE.max}cm 사이여야 합니다`);
  }
  if (
    waistCircumferenceCm &&
    !(waistCircumferenceCm >= WAIST_CIRCUMFERENCE_RANGE.min && waistCircumferenceCm <= WAIST_CIRCUMFERENCE_RANGE.max)
  ) {
    throw new Error(`허리둘레는 ${WAIST_CIRCUMFERENCE_RANGE.min}~${WAIST_CIRCUMFERENCE_RANGE.max}cm 사이여야 합니다`);
  }

  const bmi = weightKg / (H / 100) ** 2;
  const factor = BODY_TYPE_FACTOR[bodyType] * (1 + (bmi - 22) * 0.02);

  const shoulderWidth = shoulderCm && shoulderCm > 0 ? shoulderCm : H * 0.26 * Math.sqrt(factor);
  const hipWidth = shoulderWidth * 0.82 * factor;
  // 허리둘레를 앞에서 본 폭으로 바꿀 때 둘레 / 2.9 정도 (타원이라 π보다 조금 작게)
  const waistWidth =
    waistCircumferenceCm && waistCircumferenceCm > 0 ? waistCircumferenceCm / 2.9 : shoulderWidth * 0.66 * factor;

  return {
    heightCm: H,
    factor,
    headHeight: H / 7.5,
    headWidth: H * 0.085,
    neckWidth: H * 0.065,
    neckY: H / 7.5,
    shoulderY: H * 0.18,
    chestY: H * 0.27,
    waistY: H * 0.39,
    pantsWaistY: H * 0.42,
    hipY: H * 0.49,
    crotchY: H * 0.53,
    kneeY: H * 0.73,
    ankleY: H * 0.96,
    shoulderWidth,
    chestWidth: shoulderWidth * 0.8 * factor,
    waistWidth,
    hipWidth,
    legX: hipWidth / 4,
  };
}

export function toGeometry(body: Body): MannequinGeometry {
  return {
    centerXCm: 0,
    shoulderYCm: body.shoulderY - COLLAR_ABOVE_SHOULDER_CM,
    waistYCm: body.pantsWaistY,
  };
}
