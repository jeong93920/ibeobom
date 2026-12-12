import { ImportError, type ProductRef } from './types.ts';
import { isSafePublicUrl, parseProductUrl } from './url.ts';

// 앱 공유하기가 만들어 주는 짧은 링크 (AppsFlyer OneLink)
// 예: https://musinsa.onelink.me/PvkC/x6sgm0gi, https://29cm.onelink.me/1080201211/8j1335zv
// 이 두 곳 말고는 서버가 요청을 보내지 않는다.
const SHORT_LINK_HOSTS = new Set(['musinsa.onelink.me', '29cm.onelink.me']);

const TIMEOUT_MS = 5000;
const USER_AGENT = 'ibeobom/0.1 (+https://github.com/jeong93920/ibeobom)';

export function isShortLink(url: URL): boolean {
  return SHORT_LINK_HOSTS.has(url.hostname.toLowerCase());
}

type FetchLike = (input: URL, init: RequestInit) => Promise<Response>;

// 짧은 링크에 한 번만 요청해서 301 응답의 Location에서 상품 번호를 꺼낸다.
//
// - 리다이렉트를 따라가지 않는다 (redirect: 'manual').
//   Location이 무신사 주소여도 무신사에는 요청하지 않는다. 무신사 robots.txt가
//   명단에 없는 봇을 모두 막고 있기 때문이다 (#3).
// - Location에는 공유한 사람의 무신사 아이디(af_referrer_customer_id)가 들어 있어서
//   원본 주소는 버리고 깨끗한 주소(canonicalUrl)만 돌려준다.
// - 브라우저인 척하지 않는다. 브라우저 User-Agent로 보내면 301 대신 자바스크립트로
//   이동하는 HTML이 온다.
export async function resolveShortLink(
  url: URL,
  fetchFn: FetchLike = fetch,
): Promise<ProductRef> {
  if (!isShortLink(url) || !isSafePublicUrl(url)) {
    throw new ImportError('UNSUPPORTED_SHOP', '무신사·29CM 공유 링크만 담을 수 있어요.');
  }

  let res: Response;
  try {
    res = await fetchFn(url, {
      method: 'GET',
      redirect: 'manual',
      headers: { 'user-agent': USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new ImportError(
      'SHORT_LINK_FAILED',
      '공유 링크를 확인하지 못했어요. 잠시 뒤 다시 시도하거나 상품 페이지 주소를 붙여넣어 주세요.',
    );
  }

  const location = res.headers.get('location');
  if (res.status < 300 || res.status >= 400 || !location) {
    throw new ImportError(
      'SHORT_LINK_FAILED',
      '공유 링크가 상품 페이지로 연결되지 않아요. 상품 페이지 주소를 붙여넣어 주세요.',
    );
  }

  let target: URL;
  try {
    target = new URL(location, url);
  } catch {
    throw new ImportError('SHORT_LINK_FAILED', '공유 링크가 가리키는 주소가 올바르지 않아요.');
  }

  const ref = parseProductUrl(target);
  if (!ref) {
    throw new ImportError('NOT_PRODUCT_PAGE', '상품 페이지 링크가 아니에요.');
  }
  return ref;
}
