import { NextResponse } from 'next/server';
import { validateLookInput } from '@/lib/looks/looks';
import { createClient } from '@/lib/supabase/server';

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return errorResponse('로그인이 필요합니다.', 401);
    }

    const { data, error } = await supabase
      .from('looks')
      .select('id, user_id, name, items, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;

    return NextResponse.json({ looks: data ?? [] });
  } catch (error) {
    console.error('[looks] 목록 조회 실패', error);
    return errorResponse('저장된 코디를 불러오지 못했습니다.', 500);
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return errorResponse('로그인이 필요합니다.', 401);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse('JSON 형식이 올바르지 않습니다.', 400);
    }

    const parsed = validateLookInput(body);
    if ('error' in parsed) {
      return errorResponse(parsed.error, 400);
    }

    const { data, error } = await supabase
      .from('looks')
      .insert({
        user_id: user.id,
        name: parsed.data.name,
        items: parsed.data.items,
      })
      .select('id, user_id, name, items, created_at')
      .single();

    if (error) throw error;

    return NextResponse.json({ look: data }, { status: 201 });
  } catch (error) {
    console.error('[looks] 저장 실패', error);
    return errorResponse('코디를 저장하지 못했습니다. 다시 시도해 주세요.', 500);
  }
}