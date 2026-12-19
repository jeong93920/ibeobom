import type { NextRequest } from 'next/server';
import { json, session } from '@/lib/fitting-render/session';
import { bucket, fromDataUrl, removeUserFolder } from '@/lib/fitting-render/store';

// 마네킹 확정: 마네킹 설정 화면이 그린 내 마네킹 그림을 저장하고 새 버전을 정한다.
// 체형을 다시 저장하면(PUT /api/body-profile) 버전이 지워져서 다시 확정해야 피팅룸을 쓸 수 있다.
export async function POST(request: NextRequest) {
  try {
    const s = await session();
    if (!s) return json({ error: '로그인이 필요합니다.' }, 401);
    if (!s.profile) return json({ error: '마네킹을 먼저 저장해 주세요.' }, 400);
    const body = await request.json().catch(() => null);
    const png = fromDataUrl(body?.png);
    if (!png) return json({ error: '마네킹 그림이 올바르지 않아요.' }, 400);
    const version = Date.now().toString(36);
    const up = await (await bucket()).upload(`${s.user.id}/${version}/mannequin.png`, png, { contentType: 'image/png', upsert: true });
    if (up.error) throw up.error;
    const { error } = await s.supabase
      .from('body_profiles')
      .update({ detail_measurements: { ...s.detail, fitting_version: version } })
      .eq('user_id', s.user.id);
    if (error) throw error;
    // 예전 마네킹과 거기 입힌 옷 그림은 지운다 (실패해도 확정은 된 것)
    await removeUserFolder(s.user.id, version).catch(() => {});
    return json({ version });
  } catch {
    return json({ error: '마네킹을 확정하지 못했어요. 다시 시도해 주세요.' }, 500);
  }
}
