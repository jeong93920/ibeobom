import { ImportError, type ProductRef } from './types.ts';

// 붙여넣은 글에서 첫 번째 링크를 꺼낸다.
// 앱 공유는 "[무신사] 상품명 https://..." 처럼 글과 링크가 섞여 온다.
export function extractUrl(text: string): URL {
  const match = text.match(/https?:\/\/[^\s<>"'`]+/i);
  if (!match) {
    throw new ImportError('INVALID_URL', '링크를 찾지 못했어요. 상품 링크를 붙여넣어 주세요.');
  }
  // 문장 끝에 붙은 괄호나 마침표는 링크가 아님
  const raw = match[0].replace(/[).,!?\]]+$/, '');
  try {
    return new URL(raw);
  } catch {
    throw new ImportError('INVALID_URL', '링크 모양이 올바르지 않아요.');
  }
}

const MUSINSA_HOSTS = new Set(['musinsa.com', 'www.musinsa.com', 'm.musinsa.com', 'store.musinsa.com']);
const CM29_HOSTS = new Set(['29cm.co.kr', 'www.29cm.co.kr', 'm.29cm.co.kr', 'product.29cm.co.kr', 'shop.29cm.co.kr']);

export function isShopHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return MUSINSA_HOSTS.has(host) || CM29_HOSTS.has(host);
}

// 상품 링크면 쇼핑몰과 상품 번호를 돌려주고, 아니면 null
export function parseProductUrl(url: URL): ProductRef | null {
  const host = url.hostname.toLowerCase();
  const path = url.pathname;

  if (MUSINSA_HOSTS.has(host)) {
    // /products/4651355, 예전 주소 /app/goods/4651355, /goods/4651355
    const m = path.match(/^\/(?:products|app\/goods|goods)\/(\d+)(?:\/|$)/);
    if (!m) return null;
    return {
      shop: 'musinsa',
      productId: m[1],
      canonicalUrl: `https://www.musinsa.com/products/${m[1]}`,
    };
  }

  if (CM29_HOSTS.has(host)) {
    // /products/3931126, 예전 주소 product.29cm.co.kr/catalog/3931126,
    // 장바구니에 걸린 주소 /product/catalog/3931126
    const m = path.match(/^\/(?:products|catalog|product\/catalog)\/(\d+)(?:\/|$)/);
    if (!m) return null;
    return {
      shop: '29cm',
      productId: m[1],
      canonicalUrl: `https://www.29cm.co.kr/products/${m[1]}`,
    };
  }

  return null;
}

// 우리 서버가 내부망 주소로 요청을 보내지 않게 막는다.
// (DNS로 내부 주소를 가리키는 경우까지는 막지 못함)
export function isSafePublicUrl(url: URL): boolean {
  if (url.protocol !== 'https:') return false;
  if (url.username || url.password) return false;
  if (url.port && url.port !== '443') return false;
  const host = url.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost')) return false;
  if (host.endsWith('.local') || host.endsWith('.internal')) return false;
  // IP 주소를 직접 쓴 링크는 받지 않음 (IPv4, IPv6)
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[')) return false;
  if (!host.includes('.')) return false;
  return true;
}
