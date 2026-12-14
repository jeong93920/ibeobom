import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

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

export async function PUT() {
  return NextResponse.json({ message: 'Not implemented yet' }, { status: 501 });
}
