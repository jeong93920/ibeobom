import { NextResponse } from 'next/server';
import { CLOSET_BUCKET, isOwnPhoto } from '@/lib/closet/closet';
import { removeItemLayers } from '@/lib/fitting-render/store';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

// 직접 올린 옷과 사진을 지운다. 산 옷은 PATCH /api/cart/:id로 지운다.
export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return errorResponse('로그인이 필요합니다.', 401);

    const notFound = '옷장에서 이 옷을 찾을 수 없습니다.';
    if (!UUID.test(id)) return errorResponse(notFound, 404);

    const { data: item, error: findError } = await supabase
      .from('closet_items')
      .select('cutout_image_path')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle();
    if (findError) throw findError;
    if (!item) return errorResponse(notFound, 404);

    // AI 피팅에서 이 옷을 입힌 그림도 같이 지운다
    await removeItemLayers(user.id, id);

    // 기록이 먼저 사라지면 사진이 남아 있어도 알 수 없으므로 사진부터 지운다
    if (isOwnPhoto(user.id, item.cutout_image_path)) {
      const { error } = await createAdminClient()
        .storage.from(CLOSET_BUCKET)
        .remove([item.cutout_image_path]);
      if (error) throw error;
    }

    const { error } = await supabase
      .from('closet_items')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);
    if (error) throw error;

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('[closet] 삭제 실패', error);
    return errorResponse('옷을 지우지 못했습니다. 다시 시도해 주세요.', 500);
  }
}
