import type { NextRequest } from 'next/server';
import { RenderError, renderImage, setOidcToken } from '@/lib/fitting-render/gemini';
import { renderPrompt } from '@/lib/fitting-render/prompt';
import { closetPhoto, fittingItem, json, session } from '@/lib/fitting-render/session';
import { DAILY_LIMIT, fromDataUrl, returnRenderSlot, takeRenderSlot } from '@/lib/fitting-render/store';

// Gemini는 그림 1장에 10~20초 걸린다
export const maxDuration = 60;

const num = (v: unknown, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null);

// 장바구니나 내 옷장의 옷 하나를 내 마네킹에 입힌 그림을 Gemini로 만든다.
// 옷 자리를 칠한 초록 마네킹 그림(fill)과 높이는 피팅룸 화면이 마네킹 화면(public/mannequin)으로 만들어 보낸다.
// 받은 그림에서 옷만 오리고 검사하는 것도 화면 쪽이 하고, 합격하면 /api/fitting/layer로 저장한다.
export async function POST(request: NextRequest) {
  try {
    setOidcToken(request.headers.get('x-vercel-oidc-token'));
    const s = await session();
    if (!s) return json({ error: '로그인이 필요해요.' }, 401);
    if (!s.version) return json({ error: '마네킹 설정에 마네킹을 먼저 확정해 주세요.' }, 409);
    const body = await request.json().catch(() => null);
    const found = await fittingItem(s.supabase, s.user.id, String(body?.cartItemId ?? ''));
    if (!found) return json({ error: '장바구니와 옷장에 없는 옷이에요.' }, 404);
    const { item, photoPath } = found;
    if (!item.category) return json({ error: '옷 종류를 먼저 채워 주세요.' }, 400);
    // 내 옷장에 올린 사진은 사용자가 보내도 된다고 동의한 요청만 구글 AI로 보낸다
    if (photoPath && body?.sendPhoto !== true) return json({ error: '옷 사진을 구글 AI로 보내도 되는지 먼저 확인해 주세요.' }, 400);
    const image = photoPath ? await closetPhoto(photoPath) : (item.pickedImage ?? item.images[0]);
    if (!image) return json({ error: '입힐 상품 사진이 없어요.' }, 400);
    const fill = fromDataUrl(body?.fill);
    const cm = num(body?.cm, 100, 220), hem = num(body?.heights?.hem, -20, 220);
    const waist = body?.heights?.waist === undefined ? undefined : num(body.heights.waist, 0, 220);
    if (!fill || cm === null || hem === null || waist === null) return json({ error: '입힐 준비 그림이 올바르지 않아요.' }, 400);

    const slot = await takeRenderSlot();
    if (!slot) {
      return json({ error: `오늘 입혀 볼 수 있는 양(${DAILY_LIMIT}장)을 다 썼어요. 내일 다시 시도해 주세요.` }, 429);
    }
    const kind = item.category === 'bottom' ? 'bottom' : 'top';
    const prompt = renderPrompt(kind, `${item.brand} ${item.name}`.trim(), cm, { hem, waist }, item.overrides.color);
    try {
      const raw = await renderImage(fill, image, prompt);
      return json({ raw });
    } catch (e) {
      // 구글이 그림을 만들기 전에 실패한 것(바쁨, 상품 사진 없음, 로그인 실패)은 하루 상한에 세지 않는다
      if (e instanceof RenderError && [400, 429, 503].includes(e.status)) await returnRenderSlot(slot).catch(() => {});
      throw e;
    }
  } catch (e) {
    if (e instanceof RenderError) return json({ error: e.message }, e.status);
    return json({ error: '옷을 입히지 못했어요. 잠시 뒤 다시 시도해 주세요.' }, 500);
  }
}
