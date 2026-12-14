import type {
  GarmentCategory,
  SizeTable,
} from '../../shared/size-types.ts';

import { sameSize } from '../../shared/effective-item.ts';

// 마네킹의 기준 좌표 (cm)
// 좌측 상단을 원점으로 가정
export interface MannequinGeometry {
  centerXCm: number;
  shoulderYCm: number;
  waistYCm: number;
}

// 옷의 크기 및 위치 계산에 필요한 입력값
export interface GarmentPlacementInput {
  category: GarmentCategory;
  sizeTable?: SizeTable | null;
  selectedSize: string;

  // 배경 제거 후 옷 이미지의 테두리 상자 크기
  imageWidth: number;
  imageHeight: number;

  mannequin: MannequinGeometry;
}

// 계산 결과 (cm)
export interface GarmentPlacementResult {
  widthCm: number;
  heightCm: number;
  xCm: number;
  yCm: number;
  usedFallback: boolean;
}

// 실측표가 없는 경우 사용할 임시 기본 총장
// 추후 B 담당자와 협의하여 확정
const DEFAULT_LENGTH_CM: Record<GarmentCategory, number> = {
  top: 65,
  bottom: 100,
  outer: 75,
};

// 옷의 크기 및 위치 계산
export function calculateGarmentPlacement(
  input: GarmentPlacementInput,
): GarmentPlacementResult {
  const {
    category,
    sizeTable,
    selectedSize,
    imageWidth,
    imageHeight,
    mannequin,
  } = input;

  // 잘못된 이미지 크기 검사
  if (
    !Number.isFinite(imageWidth) ||
    !Number.isFinite(imageHeight) ||
    imageWidth <= 0 ||
    imageHeight <= 0
  ) {
    throw new Error("유효하지 않은 이미지 크기");
  }

  // 마네킹 좌표 검사
  if (
    !Number.isFinite(mannequin.centerXCm) ||
    !Number.isFinite(mannequin.shoulderYCm) ||
    !Number.isFinite(mannequin.waistYCm)
  ) {
    throw new Error("유효하지 않은 마네킹 좌표");
  }

  // 의류 종류와 실측표 종류가 일치하는지 확인
  if (sizeTable && sizeTable.category !== category) {
    throw new Error("의류 종류와 실측표 종류 불일치");
  }

// 팀 공통 사이즈 비교 규칙으로 실측표 조회
const matchedSize = sizeTable
  ? Object.keys(sizeTable.sizes).find(
      (size) => sameSize(size, selectedSize),
    )
  : undefined;

// 선택한 사이즈의 실측 총장 확인
const measuredLength =
  matchedSize !== undefined
    ? sizeTable?.sizes[matchedSize]?.length
    : undefined;

  const hasValidLength =
    typeof measuredLength === "number" &&
    Number.isFinite(measuredLength) &&
    measuredLength > 0;

  // 실측 총장이 없으면 기본값 사용
  const heightCm = hasValidLength
    ? measuredLength
    : DEFAULT_LENGTH_CM[category];

  // 이미지의 원래 가로세로 비율 유지
  const aspectRatio = imageWidth / imageHeight;
  const widthCm = heightCm * aspectRatio;

  // 마네킹 중심선에 맞춰 가로 위치 계산
  const xCm = mannequin.centerXCm - widthCm / 2;

  // 의류 종류에 따라 세로 위치 결정
  const yCm =
    category === "bottom"
      ? mannequin.waistYCm
      : mannequin.shoulderYCm;

  return {
    widthCm,
    heightCm,
    xCm,
    yCm,
    usedFallback: !hasValidLength,
  };
}
