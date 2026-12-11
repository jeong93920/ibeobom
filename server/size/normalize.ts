import type {
  TopMeasurements,
  BottomMeasurements,
} from "../../shared/size-types";

// 정규화된 실측 항목의 이름
type MeasurementKey =
  | keyof TopMeasurements
  | keyof BottomMeasurements;

// 원본 측정 항목명과 공통 필드의 매핑
const MEASUREMENT_ALIASES: Record<string, MeasurementKey> = {
  // 총장
  총장: "length",
  총길이: "length",
  length: "length",

  // 어깨너비
  어깨: "shoulder",
  어깨너비: "shoulder",
  어깨넓이: "shoulder",
  shoulder: "shoulder",

  // 가슴단면
  가슴: "chest",
  가슴단면: "chest",
  가슴너비: "chest",
  가슴둘레: "chest",
  chest: "chest",

  // 소매길이
  소매: "sleeve",
  소매길이: "sleeve",
  소매장: "sleeve",
  sleeve: "sleeve",

  // 허리단면
  허리: "waist",
  허리단면: "waist",
  허리너비: "waist",
  허리둘레: "waist",
  waist: "waist",

  // 허벅지단면
  허벅지: "thigh",
  허벅지단면: "thigh",
  허벅지너비: "thigh",
  허벅지둘레: "thigh",
  thigh: "thigh",

  // 밑위
  밑위: "rise",
  밑위길이: "rise",
  밑위너비: "rise",
  rise: "rise",

  // 밑단단면
  밑단: "hem",
  밑단단면: "hem",
  밑단너비: "hem",
  밑단둘레: "hem",
  hem: "hem",

  // 엉덩이단면 (선택 항목)
  엉덩이: "hip",
  엉덩이단면: "hip",
  엉덩이너비: "hip",
  엉덩이둘레: "hip",
  힙: "hip",
  hip: "hip",
};

// 측정 항목명을 공통 필드명으로 변환
export function normalizeMeasurementName(
  name: string,
): MeasurementKey | null {
  const cleanedName = name
    .trim()
    .replace(/\s+/g, "")
    .toLowerCase();

  if (
    !Object.prototype.hasOwnProperty.call(
      MEASUREMENT_ALIASES,
      cleanedName,
    )
  ) {
    return null;
  }

  return MEASUREMENT_ALIASES[cleanedName];
}

// 단면 또는 둘레로 측정할 수 있는 항목
const WIDTH_MEASUREMENTS = new Set<MeasurementKey>([
  "chest",
  "waist",
  "thigh",
  "hem",
  "hip",
]);

// 실측값을 cm 단위의 공통 측정 기준으로 변환
export function normalizeMeasurementValue(
  key: MeasurementKey,
  value: number,
  basis?: "flat" | "circumference",
): number | null {
  // 잘못된 숫자는 변환 실패 처리
  if (!Number.isFinite(value) || value <= 0) {
    return null;
  }

  // 길이 및 어깨너비는 그대로 유지
  if (!WIDTH_MEASUREMENTS.has(key)) {
    return basis === "circumference" ? null : value;
  }

  // 둘레는 단면으로 변환
  if (basis === "circumference") {
    return value / 2;
  }

  // 이미 단면이면 그대로 유지
  if (basis === "flat") {
    return value;
  }

  // 측정 기준이 불명확하면 임의로 추정하지 않음
  return null;
}
