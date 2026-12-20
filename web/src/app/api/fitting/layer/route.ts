import type { NextRequest } from 'next/server';
import { fittingItem, json, session } from '@/lib/fitting-render/session';
import { bucket, fromDataUrl, isVersion, layerName, signed } from '@/lib/fitting-render/store';

// 오려 낸 옷 그림(투명 PNG)을 지금 확정한 마네킹 버전 폴더에 저장한다
export async function PUT(request: NextRequest) {
  try {
    const s = await session();
    if (!s) return json({ error: '로그인이 필요합니다.' }, 401);
    const body = await request.json().catch(() => null);
    // 렌더하는 사이 마네킹을 다시 확정했으면 예전 몸에 맞춘 그림이라 버린다
    if (!s.version || !isVersion(body?.version) || body.version !== s.version) return json({ error: '마네킹이 바뀌었어요. 다시 입혀 주세요.' }, 409);
    const item = (await fittingItem(s.supabase, s.user.id, String(body?.cartItemId ?? '')))?.item;
    const size = typeof body?.size === 'string' ? body.size.trim() : '';
    if (!item || !size || size.length > 20) return json({ error: '장바구니와 내 옷장에 없는 옷이에요.' }, 404);
    const png = fromDataUrl(body?.layer, 4_000_000);
    if (!png) return json({ error: '옷 그림이 올바르지 않아요.' }, 400);
    const path = `${s.user.id}/${s.version}/${layerName(item.id, size)}`;
    const up = await (await bucket()).upload(path, png, { contentType: 'image/png', upsert: true });
    if (up.error) throw up.error;
    const url = (await signed([path])).get(path) ?? null;
    return json({ key: layerName(item.id, size).replace(/\.png$/, ''), url });
  } catch {
    return json({ error: '옷 그림을 저장하지 못했어요.' }, 500);
  }
}
