import type { ReferenceGarment } from '../../shared/types.ts';

type MeasurementKey =
  'length' | 'shoulder' | 'chest' | 'sleeve' | 'waist' | 'hip' | 'thigh' | 'rise' | 'hem';

// #14의 SizeTable과 구조적으로 호환되는 비교 함수 입력 규격.
// #14 병합 후 공통 타입을 직접 재사용한다.
export interface ComparisonSizeTable {
  category: 'top' | 'bottom' | 'outer';
  unit: 'cm';
  sizes: Record<string, Partial<Record<MeasurementKey, number>>>;
}

export interface MeasurementDifference {
  key: MeasurementKey;
  label: string;
  referenceCm: number;
  productCm: number;
  differenceCm: number;
}

export interface SizeComparison {
  size: string;
  differences: MeasurementDifference[];
  score: number | null;
}

export interface SizeComparisonResult {
  unit: 'cm';
  comparisons: SizeComparison[];
  comparedFields: MeasurementKey[];
  recommendedSize: string | null;
  recommendedSizes: string[];
}

const TOP_FIELDS: MeasurementKey[] = ['length', 'shoulder', 'chest', 'sleeve'];

const BOTTOM_FIELDS: MeasurementKey[] = ['length', 'waist', 'hip', 'thigh', 'rise', 'hem'];

const LABELS: Record<MeasurementKey, string> = {
  length: '총장',
  shoulder: '어깨너비',
  chest: '가슴단면',
  sleeve: '소매길이',
  waist: '허리단면',
  hip: '엉덩이단면',
  thigh: '허벅지단면',
  rise: '밑위',
  hem: '밑단단면',
};

function isValidMeasurement(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function roundCm(value: number): number {
  return Math.round(value * 100) / 100;
}

// 기준 옷 대비 실측 차이 계산 및 사이즈 추천 (#16)
// D-08: 신체 치수가 아닌 기준 옷과 비교
// D-10: 숫자 계산 및 추천은 코드에서 수행
export function compareSizes(
  sizeTable: ComparisonSizeTable,
  reference: Pick<ReferenceGarment, 'category' | 'measurements'>,
): SizeComparisonResult {
  const expectedCategory = sizeTable.category === 'outer' ? 'top' : sizeTable.category;

  if (reference.category !== expectedCategory) {
    throw new Error('상품과 기준 옷의 종류가 일치하지 않아요.');
  }

  if (sizeTable.unit !== 'cm') {
    throw new Error('실측표의 단위가 올바르지 않아요.');
  }

  const fields = expectedCategory === 'bottom' ? BOTTOM_FIELDS : TOP_FIELDS;

  const entries = Object.entries(sizeTable.sizes);

  // 모든 사이즈와 기준 옷에 존재하는 공통 실측 항목
  const comparedFields = fields.filter(
    (key) =>
      entries.length > 0 &&
      isValidMeasurement(reference.measurements[key]) &&
      entries.every(([, measurements]) => isValidMeasurement(measurements[key])),
  );

  // 핵심 너비 정보가 없으면 실측 비교만 제공하고 추천은 보류한다.
  const requiredField = expectedCategory === 'bottom' ? 'waist' : 'chest';
  const canRecommend = comparedFields.includes(requiredField);

  const comparisons: SizeComparison[] = entries.map(([size, measurements]) => {
    const differences: MeasurementDifference[] = [];

    for (const key of fields) {
      const referenceCm = reference.measurements[key];
      const productCm = measurements[key];

      if (!isValidMeasurement(referenceCm) || !isValidMeasurement(productCm)) {
        continue;
      }

      differences.push({
        key,
        label: LABELS[key],
        referenceCm,
        productCm,
        differenceCm: roundCm(productCm - referenceCm),
      });
    }

    // 추천 점수는 모든 후보의 동일한 실측 항목으로 계산
    const score = canRecommend
      ? comparedFields.reduce((sum, key) => {
          const difference = differences.find((item) => item.key === key);

          return sum + Math.abs(difference!.differenceCm);
        }, 0) / comparedFields.length
      : null;

    return {
      size,
      differences,
      score,
    };
  });

  const comparable = comparisons.filter((item) => item.score !== null);

  let recommendedSizes: string[] = [];

  if (comparable.length > 0) {
    const bestScore = Math.min(...comparable.map((item) => item.score!));

    recommendedSizes = comparable
      .filter((item) => Math.abs(item.score! - bestScore) < 1e-9)
      .map((item) => item.size);
  }

  return {
    unit: 'cm',
    comparisons,
    comparedFields,
    recommendedSize: recommendedSizes[0] ?? null,
    recommendedSizes,
  };
}
