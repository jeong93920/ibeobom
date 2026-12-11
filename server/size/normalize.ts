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

// 내부 정규화 함수에서 사용할 임시 입력 타입
type NormalizationInput = {
  category: import("../../shared/size-types").GarmentCategory;
  unit: "cm";
  rows: {
    size: string;
    measurements: {
      name: string;
      value: number;
      basis?: import("../../shared/size-types").MeasurementBasis;
    }[];
  }[];
};

// 카테고리별 지원 측정 항목
const TOP_KEYS = new Set<MeasurementKey>([
  "length",
  "shoulder",
  "chest",
  "sleeve",
]);

const BOTTOM_KEYS = new Set<MeasurementKey>([
  "length",
  "waist",
  "thigh",
  "rise",
  "hem",
  "hip",
]);

// 전체 실측표 정규화
export function normalizeSizeTable(
  input: NormalizationInput,
  raw: unknown = input,
): import("../../shared/size-types").NormalizationResult {
  const fail = (reason: string) => ({
    success: false as const,
    raw,
    reason,
  });

  if (
    !["top", "bottom", "outer"].includes(input.category)
  ) {
    return fail("지원하지 않는 의류 카테고리");
  }

  if (input.unit !== "cm") {
    return fail("지원하지 않는 측정 단위");
  }

  if (input.rows.length === 0) {
    return fail("실측표 데이터 없음");
  }

  const allowedKeys =
    input.category === "bottom" ? BOTTOM_KEYS : TOP_KEYS;

  const sizes: Record<
    string,
    { length: number } &
      Partial<Record<MeasurementKey, number>>
  > = Object.create(null);

  for (const row of input.rows) {
    const size = row.size.trim();

    if (!size) {
      return fail("사이즈 이름 없음");
    }

    if (Object.prototype.hasOwnProperty.call(sizes, size)) {
      return fail(`중복 사이즈: ${size}`);
    }

    const measurements: Partial<
      Record<MeasurementKey, number>
    > = {};

    for (const item of row.measurements) {
      const key = normalizeMeasurementName(item.name);

      // 지원하지 않는 항목은 원본에만 보관
      if (key === null || !allowedKeys.has(key)) {
        continue;
      }

      const name = item.name.replace(/\s+/g, "");

      // 항목명에 명시된 측정 기준 확인
      const explicitBasis = name.endsWith("둘레")
        ? "circumference"
        : name.endsWith("단면") || name.endsWith("너비")
          ? "flat"
          : undefined;

      if (
        item.basis &&
        explicitBasis &&
        item.basis !== explicitBasis
      ) {
        return fail(`측정 기준 충돌: ${item.name}`);
      }

      const basis = explicitBasis ?? item.basis;

      const value = normalizeMeasurementValue(
        key,
        item.value,
        basis,
      );

      if (value === null) {
        return fail(`실측값 변환 실패: ${size} / ${item.name}`);
      }

      if (
        measurements[key] !== undefined &&
        measurements[key] !== value
      ) {
        return fail(`중복 실측값 충돌: ${size} / ${item.name}`);
      }

      measurements[key] = value;
    }

    // 총장은 크기 계산에 필요한 필수 항목
    if (measurements.length === undefined) {
      return fail(`총장 누락: ${size}`);
    }

    sizes[size] = {
      ...measurements,
      length: measurements.length,
    };
  }

  return {
    success: true,
    raw,
    data: {
      category: input.category,
      unit: "cm",
      sizes,
    },
  };
}
