import type { ShopType } from '../../shared/types.ts';
import { ImportError } from './types.ts';
import { isShortLink } from './short-link.ts';
import { extractUrl, isShopHost, parseProductUrl } from './url.ts';

// 붙여넣기 화면(#26)이 서버에 보내기 전에 먼저 확인하는 함수.
// 네트워크 요청 없이 글만 본다. 최종 판단은 서버(resolveProductRef)가 한다.
export type PasteCheck =
  | { ok: true; shop: ShopType; productId?: string }
  | { ok: false; message: string };

const SHOP_BY_SHORT_HOST: Record<string, ShopType> = {
  'musinsa.onelink.me': 'musinsa',
  '29cm.onelink.me': '29cm',
};

export function checkPastedText(text: string): PasteCheck {
  if (!text.trim()) return { ok: false, message: '상품 링크를 붙여넣어 주세요.' };

  let url: URL;
  try {
    url = extractUrl(text);
  } catch (e) {
    return { ok: false, message: e instanceof ImportError ? e.message : '링크를 찾지 못했어요.' };
  }

  const ref = parseProductUrl(url);
  if (ref) return { ok: true, shop: ref.shop, productId: ref.productId };

  // 짧은 링크는 서버가 풀어야 상품 번호를 안다
  if (isShortLink(url)) return { ok: true, shop: SHOP_BY_SHORT_HOST[url.hostname.toLowerCase()] };

  if (isShopHost(url.hostname)) {
    return { ok: false, message: '상품 페이지 링크가 아니에요. 상품을 연 화면의 링크를 붙여넣어 주세요.' };
  }
  return { ok: false, message: '지금은 무신사와 29CM 상품만 담을 수 있어요.' };
}

// 로그인한 뒤 돌아올 담기 화면 주소. 공유 문구 전체가 아니라 링크만 남긴다.
export function addPathFor(text: string): string {
  try {
    return `/add?url=${encodeURIComponent(extractUrl(text).href)}`;
  } catch {
    return '/add';
  }
}

// 공유하기(share_target)로 열리면 앱마다 제목·글·링크를 나눠 보내는 방식이 다르다.
// 링크가 있는 칸을 찾아 하나의 글로 합친다.
export function sharedText(params: { title?: string; text?: string; url?: string }): string {
  const parts = [params.text, params.url, params.title]
    .map((p) => p?.trim() ?? '')
    .filter((p) => p !== '');
  return [...new Set(parts)].join(' ');
}
