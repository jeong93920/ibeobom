import { NextResponse } from 'next/server';
import {
  isValidUuid,
  parseLookItems,
  validateLookName,
  type LookItem,
} from '@/lib/looks/looks';
import { createClient } from '@/lib/supabase/server';

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return errorResponse('로그인이 필요합니다.', 401);
    }

    const notFound = '저장된 코디를 찾을 수 없습니다.';
    if (!isValidUuid(id)) {
      return errorResponse(notFound, 404);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse('JSON 형식이 올바르지 않습니다.', 400);
    }

    if (!body || typeof body !== 'object') {
      return errorResponse('요청 본문이 올바르지 않습니다.', 400);
    }

    const record = body as Record<string, unknown>;
    const updates: { name?: string; items?: LookItem[] } = {};

    if (record.name !== undefined) {
      const nameResult = validateLookName(record.name);
      if ('error' in nameResult) {
        return errorResponse(nameResult.error, 400);
      }
      updates.name = nameResult.name;
    }

    if (record.items !== undefined) {
      const itemsResult = parseLookItems(record.items);
      if ('error' in itemsResult) {
        return errorResponse(itemsResult.error, 400);
      }
      updates.items = itemsResult.items;
    }

    if (Object.keys(updates).length === 0) {
      return errorResponse('수정할 항목(name 또는 items)이 없습니다.', 400);
    }

    const { data, error } = await supabase
      .from('looks')
      .update(updates)
      .eq('id', id)
      .eq('user_id', user.id)
      .select('id, user_id, name, items, created_at')
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return errorResponse(notFound, 404);
    }

    return NextResponse.json({ look: data });
  } catch (error) {
    console.error('[looks] 수정 실패', error);
    return errorResponse('코디를 수정하지 못했습니다. 다시 시도해 주세요.', 500);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return errorResponse('로그인이 필요합니다.', 401);
    }

    const notFound = '저장된 코디를 찾을 수 없습니다.';
    if (!isValidUuid(id)) {
      return errorResponse(notFound, 404);
    }

    const { data, error } = await supabase
      .from('looks')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return errorResponse(notFound, 404);
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('[looks] 삭제 실패', error);
    return errorResponse('코디를 삭제하지 못했습니다. 다시 시도해 주세요.', 500);
  }
}