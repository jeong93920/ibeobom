import { NextResponse } from 'next/server';
import { removeItemLayers } from '@/lib/fitting-render/store';
import { createClient } from '@/lib/supabase/server';
import { OverrideError, parseOverrideRequest } from '../../../../../../../server/cart/overrides.ts';
import { effectiveItem, needsRedraw } from '../../../../../../../shared/effective-item.ts';

function errorResponse(code: string, message: string, status: number) {
  return NextResponse.json({ error: { code, message } }, { status });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// PUT /api/cart/:id/overrides (#27)
// 본문: { overrides: CartItemOverrides, selectedSize?: string } (server/cart/overrides.ts)
// "정보 채우기"에서 사용자가 채운 값을 이 장바구니 항목에만 저장한다. products는 건드리지 않는다.
// 사이즈 변경·옷장 이동·삭제는 PATCH /api/cart/:id (D, #18)
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse('INVALID_REQUEST', '요청 형식이 올바르지 않아요.', 400);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return errorResponse('UNAUTHORIZED', '로그인이 필요해요.', 401);

  if (!UUID.test(id)) return errorResponse('NOT_FOUND', '장바구니에서 이 옷을 찾을 수 없어요.', 404);

  // 본인 항목만 보인다 (RLS "본인만"). user_id도 한 번 더 확인
  const { data: item, error: findError } = await supabase
    .from('cart_items')
    .select('id, user_id, selected_size, status, overrides, product:products(*)')
    .eq('id', id)
    .eq('user_id', user.id)
    .neq('status', 'deleted')
    .maybeSingle();
  if (findError) {
    console.error('[overrides] cart_items 조회 실패', findError);
    return errorResponse('DB_ERROR', '저장하지 못했어요.', 500);
  }
  if (!item || !item.product) return errorResponse('NOT_FOUND', '장바구니에서 이 옷을 찾을 수 없어요.', 404);
  const product = Array.isArray(item.product) ? item.product[0] : item.product;

  let parsed;
  try {
    parsed = parseOverrideRequest(body, product, item.selected_size);
  } catch (e) {
    if (e instanceof OverrideError) return errorResponse('INVALID_OVERRIDES', e.message, 400);
    throw e;
  }

  // 색상 목록은 담을 때 쇼핑몰에서 읽은 값이라 정보 채우기가 지우지 않는다
  if (item.overrides?.colors) parsed.overrides.colors = item.overrides.colors;

  // 사진이나 색상을 바꾸면 AI 피팅에서 예전 사진으로 입힌 그림을 지운다. 그래야 새 사진으로 다시 입힌다
  if (needsRedraw(item, parsed.overrides, product)) {
    try {
      await removeItemLayers(user.id, id);
    } catch (e) {
      console.error('[overrides] 예전에 입힌 그림 삭제 실패', e);
      return errorResponse('STORAGE_ERROR', '저장하지 못했어요. 다시 시도해 주세요.', 500);
    }
  }

  const { data: saved, error: saveError } = await supabase
    .from('cart_items')
    .update({ overrides: parsed.overrides, selected_size: parsed.selectedSize ?? item.selected_size })
    .eq('id', id)
    .eq('user_id', user.id)
    .select('id, product_id, selected_size, status, overrides, created_at')
    .single();
  if (saveError || !saved) {
    console.error('[overrides] cart_items 저장 실패', saveError);
    return errorResponse('DB_ERROR', '저장하지 못했어요.', 500);
  }

  return NextResponse.json({ cartItem: saved, effective: effectiveItem(saved, product) });
}
