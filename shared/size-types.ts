// 의류 카테고리
export type GarmentCategory = "top" | "bottom" | "outer";

// 실측 너비의 측정 기준
export type MeasurementBasis = "flat" | "circumference";

// 상의 실측 항목 (cm)
export interface TopMeasurements {
  length: number;
  shoulder?: number;
  chest?: number;
  sleeve?: number;
}

// 하의 실측 항목 (cm)
export interface BottomMeasurements {
  length: number;
  waist?: number;
  thigh?: number;
  rise?: number;
  hem?: number;
  hip?: number;
}

// 실측 항목 공통 타입
export type GarmentMeasurements =
  | TopMeasurements
  | BottomMeasurements;

// 정규화된 실측표
export type SizeTable =
  | {
      category: "top" | "outer";
      unit: "cm";
      sizes: Record<string, TopMeasurements>;
    }
  | {
      category: "bottom";
      unit: "cm";
      sizes: Record<string, BottomMeasurements>;
    };

// 실측표 정규화 결과
export type NormalizationResult =
  | {
      success: true;
      data: SizeTable;
      raw: unknown;
    }
  | {
      success: false;
      raw: unknown;
      reason: string;
    };
