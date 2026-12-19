import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { HEIGHT_RANGE, WEIGHT_RANGE } from '@ibeobom/fitting';

type BodyType = 'slim' | 'normal' | 'chubby';

// 마네킹 만들기 화면(SMPL)에서 정한 값. 성별, 세부 체형 슬라이더 칸(-10~10), 고른 체형 이름, 재 본 치수(cm)
interface MannequinDetail {
  sex: 'm' | 'f';
  u: Record<string, number>;
  type: string | null;
  measures: Record<string, number>;
}

interface DetailMeasurements {
  shoulder_cm?: number;
  waist_cm?: number;
  mannequin?: MannequinDetail;
}

function numberMap(raw: unknown, min: number, max: number): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 30)) {
    const n = toFiniteNumber(v);
    if (/^[a-zA-Z]{1,20}$/.test(k) && n !== null && n >= min && n <= max) out[k] = n;
  }
  return out;
}

function normalizeMannequin(raw: unknown): MannequinDetail | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (obj.sex !== 'm' && obj.sex !== 'f') return null;
  return {
    sex: obj.sex,
    u: numberMap(obj.u, -10, 10),
    type: typeof obj.type === 'string' ? obj.type.slice(0, 20) : null,
    measures: numberMap(obj.measures, 0, 300),
  };
}

interface BodyProfileRow {
  user_id: string;
  height: number | string;
  weight: number | string;
  body_type: string;
  detail_measurements: Record<string, unknown> | null;
  updated_at: string;
}

const VALID_BODY_TYPES: ReadonlySet<string> = new Set([
  'slim',
  'normal',
  'chubby',
]);

const RANGES = {
  height: HEIGHT_RANGE,
  weight: WEIGHT_RANGE,
  shoulder_cm: { min: 30, max: 60 },
  waist_cm: { min: 50, max: 140 },
} as const;

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function normalizeDetailMeasurements(
  raw: unknown
): DetailMeasurements | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  const shoulder = toFiniteNumber(obj.shoulder_cm ?? obj.shoulderCm);
  const waist = toFiniteNumber(
    obj.waist_cm ?? obj.waistCircumferenceCm ?? obj.waistCm
  );

  const result: DetailMeasurements = {};
  if (shoulder !== null) result.shoulder_cm = shoulder;
  if (waist !== null) result.waist_cm = waist;
  const mannequin = normalizeMannequin(obj.mannequin);
  if (mannequin) result.mannequin = mannequin;

  return Object.keys(result).length > 0 ? result : null;
}

function formatProfile(row: BodyProfileRow) {
  return {
    user_id: row.user_id,
    height: Number(row.height),
    weight: Number(row.weight),
    body_type: (VALID_BODY_TYPES.has(row.body_type)
      ? row.body_type
      : 'normal') as BodyType,
    detail_measurements: normalizeDetailMeasurements(row.detail_measurements),
    // 피팅룸에 쓸 마네킹으로 확정했는지 (POST /api/fitting/mannequin이 정한다. 체형을 다시 저장하면 풀린다)
    fitting_confirmed: typeof row.detail_measurements?.fitting_version === 'string',
    updated_at: row.updated_at,
  };
}

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: '로그인이 필요합니다.' },
        { status: 401 }
      );
    }

    const { data, error } = await supabase
      .from('body_profiles')
      .select('user_id, height, weight, body_type, detail_measurements, updated_at')
      .eq('user_id', user.id)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: '체형 정보를 불러오지 못했습니다.' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      profile: data ? formatProfile(data as BodyProfileRow) : null,
    });
  } catch {
    return NextResponse.json(
      { error: '서버 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: '로그인이 필요합니다.' },
        { status: 401 }
      );
    }

    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;

    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { error: '잘못된 요청 형식입니다.' },
        { status: 400 }
      );
    }

    const height = toFiniteNumber(body.height);
    const weight = toFiniteNumber(body.weight);
    const bodyType =
      typeof body.body_type === 'string' ? body.body_type : '';

    if (
      height === null ||
      height < RANGES.height.min ||
      height > RANGES.height.max
    ) {
      return NextResponse.json(
        {
          error: `키는 ${RANGES.height.min}~${RANGES.height.max}cm 사이로 입력해 주세요.`,
        },
        { status: 400 }
      );
    }

    if (
      weight === null ||
      weight < RANGES.weight.min ||
      weight > RANGES.weight.max
    ) {
      return NextResponse.json(
        {
          error: `몸무게는 ${RANGES.weight.min}~${RANGES.weight.max}kg 사이로 입력해 주세요.`,
        },
        { status: 400 }
      );
    }

    if (!VALID_BODY_TYPES.has(bodyType)) {
      return NextResponse.json(
        { error: '체형은 마름(slim), 보통(normal), 통통(chubby) 중 선택해 주세요.' },
        { status: 400 }
      );
    }

    const detail = normalizeDetailMeasurements(body.detail_measurements);
    if (
      detail?.shoulder_cm !== undefined &&
      (detail.shoulder_cm < RANGES.shoulder_cm.min ||
        detail.shoulder_cm > RANGES.shoulder_cm.max)
    ) {
      return NextResponse.json(
        {
          error: `어깨너비는 ${RANGES.shoulder_cm.min}~${RANGES.shoulder_cm.max}cm 사이로 입력해 주세요.`,
        },
        { status: 400 }
      );
    }

    if (
      detail?.waist_cm !== undefined &&
      (detail.waist_cm < RANGES.waist_cm.min ||
        detail.waist_cm > RANGES.waist_cm.max)
    ) {
      return NextResponse.json(
        {
          error: `허리둘레는 ${RANGES.waist_cm.min}~${RANGES.waist_cm.max}cm 사이로 입력해 주세요.`,
        },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from('body_profiles')
      .upsert(
        {
          user_id: user.id,
          height,
          weight,
          body_type: bodyType,
          detail_measurements: detail,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      )
      .select('user_id, height, weight, body_type, detail_measurements, updated_at')
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: '체형 정보를 저장하지 못했습니다.' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      profile: formatProfile(data as BodyProfileRow),
    });
  } catch {
    return NextResponse.json(
      { error: '서버 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}