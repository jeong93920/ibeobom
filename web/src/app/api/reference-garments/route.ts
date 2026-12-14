import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  ReferenceGarmentError,
  parseReferenceGarmentRequest,
} from '../../../../../server/size/reference-garments.ts';

function errorResponse(code: string, message: string, status: number) {
  return NextResponse.json({ error: { code, message } }, { status });
}

// GET /api/reference-garments (#15)
// 로그인한 사용자의 기준 옷 목록 조회
export async function GET() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요해요.', 401);
  }

  const { data, error } = await supabase
    .from('reference_garments')
    .select('id, user_id, category, measurements, source, created_at')
    .eq('user_id', user.id)
    .order('category', { ascending: true });

  if (error) {
    console.error('[reference-garments] 조회 실패', error);
    return errorResponse('DB_ERROR', '기준 옷을 불러오지 못했어요.', 500);
  }

  return NextResponse.json({
    referenceGarments: data ?? [],
  });
}

// PUT /api/reference-garments (#15)
// 로그인한 사용자의 기준 옷 등록 및 수정
export async function PUT(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요해요.', 401);
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return errorResponse('INVALID_REQUEST', '요청 형식이 올바르지 않아요.', 400);
  }

  let parsed;

  try {
    parsed = parseReferenceGarmentRequest(body);
  } catch (e) {
    if (e instanceof ReferenceGarmentError) {
      return errorResponse('INVALID_REQUEST', e.message, 400);
    }

    throw e;
  }

  // 동일한 사용자의 동일한 종류 기준 옷 조회
  const { data: existing, error: findError } = await supabase
    .from('reference_garments')
    .select('id')
    .eq('user_id', user.id)
    .eq('category', parsed.category)
    .maybeSingle();

  if (findError) {
    console.error('[reference-garments] 기존 데이터 조회 실패', findError);
    return errorResponse('DB_ERROR', '기준 옷을 확인하지 못했어요.', 500);
  }

  // UNIQUE 제약조건 추가 전 임시 저장 방식.
  // 동시 요청에 대한 중복 방지는 D 담당자와 협의 필요.
  const query = existing
    ? supabase
        .from('reference_garments')
        .update({
          measurements: parsed.measurements,
          source: parsed.source,
        })
        .eq('id', existing.id)
        .eq('user_id', user.id)
    : supabase.from('reference_garments').insert({
        user_id: user.id,
        category: parsed.category,
        measurements: parsed.measurements,
        source: parsed.source,
      });

  const { data: saved, error: saveError } = await query
    .select('id, user_id, category, measurements, source, created_at')
    .single();

  if (saveError || !saved) {
    console.error('[reference-garments] 저장 실패', saveError);
    return errorResponse('DB_ERROR', '기준 옷을 저장하지 못했어요.', 500);
  }

  return NextResponse.json({
    referenceGarment: saved,
  });
}
