import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const ALLOWED_STATUSES = new Set(['cart', 'closet', 'deleted']);

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!id) {
      return NextResponse.json(
        { error: '잘못된 장바구니 항목 ID입니다.' },
        { status: 400 }
      );
    }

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

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { error: '요청 형식이 올바르지 않습니다.' },
        { status: 400 }
      );
    }

    const { selected_size, status } = body as {
      selected_size?: unknown;
      status?: unknown;
    };

    // id 모양이 아니면 DB가 오류를 내므로 먼저 거른다
    if (!UUID.test(id)) {
      return NextResponse.json(
        { error: '해당 장바구니 항목을 찾을 수 없습니다.' },
        { status: 404 }
      );
    }

    const updates: { selected_size?: string; status?: string } = {};

    if (selected_size !== undefined) {
      if (typeof selected_size !== 'string' || selected_size.trim().length === 0) {
        return NextResponse.json(
          { error: '유효한 사이즈를 선택해 주세요.' },
          { status: 400 }
        );
      }
      updates.selected_size = selected_size.trim();
    }

    if (status !== undefined) {
      if (typeof status !== 'string' || !ALLOWED_STATUSES.has(status)) {
        return NextResponse.json(
          { error: '허용되지 않은 상태 값입니다.' },
          { status: 400 }
        );
      }
      updates.status = status;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: '변경할 항목(selected_size 또는 status)이 없습니다.' },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from('cart_items')
      .update(updates)
      .eq('id', id)
      .eq('user_id', user.id)
      .select('id, user_id, product_id, selected_size, status, created_at')
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: '장바구니 항목 수정에 실패했습니다.' },
        { status: 500 }
      );
    }

    if (!data) {
      return NextResponse.json(
        { error: '해당 장바구니 항목을 찾을 수 없습니다.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ item: data });
  } catch {
    return NextResponse.json(
      { error: '서버 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}