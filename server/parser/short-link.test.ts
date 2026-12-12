import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isShortLink, resolveShortLink } from './short-link.ts';
import { ImportError } from './types.ts';

// 실제 네트워크 대신 쓰는 가짜 fetch. 받은 요청을 calls에 기록한다.
function fakeFetch(status: number, location: string | null) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = async (input: URL, init: RequestInit) => {
    calls.push({ url: input.href, init });
    const headers = new Headers();
    if (location) headers.set('location', location);
    return new Response(null, { status, headers });
  };
  return { fn, calls };
}

const isCode = (code: string) => (e: unknown) => e instanceof ImportError && e.code === code;

test('무신사 짧은 링크: Location에서 번호만 꺼내고 무신사에는 요청하지 않는다', async () => {
  const { fn, calls } = fakeFetch(
    301,
    'https://www.musinsa.com/products/6930826?af_referrer_customer_id=someone&af_referrer_uid=1-2',
  );
  const ref = await resolveShortLink(new URL('https://musinsa.onelink.me/PvkC/x6sgm0gi'), fn);

  assert.deepEqual(ref, {
    shop: 'musinsa',
    productId: '6930826',
    canonicalUrl: 'https://www.musinsa.com/products/6930826',
  });
  // 요청은 onelink.me에 딱 한 번, 리다이렉트는 따라가지 않음
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://musinsa.onelink.me/PvkC/x6sgm0gi');
  assert.equal(calls[0].init.redirect, 'manual');
  // 공유한 사람 아이디가 결과에 남지 않음
  assert.ok(!JSON.stringify(ref).includes('someone'));
});

test('29CM 짧은 링크', async () => {
  const { fn } = fakeFetch(
    301,
    'https://www.29cm.co.kr/products/4136312?utm_source=29cm_pdp_share&shortlink=8j1335zv',
  );
  const ref = await resolveShortLink(new URL('https://29cm.onelink.me/1080201211/8j1335zv'), fn);
  assert.equal(ref.shop, '29cm');
  assert.equal(ref.productId, '4136312');
});

test('onelink.me가 아닌 주소에는 요청하지 않는다', async () => {
  const { fn, calls } = fakeFetch(301, 'https://www.musinsa.com/products/1');
  for (const href of [
    'https://www.musinsa.com/products/1',
    'https://evil.onelink.me/x/y',
    'https://bit.ly/abc',
  ]) {
    await assert.rejects(resolveShortLink(new URL(href), fn), isCode('UNSUPPORTED_SHOP'));
  }
  assert.equal(calls.length, 0);
});

test('리다이렉트가 아니면 SHORT_LINK_FAILED', async () => {
  const { fn } = fakeFetch(200, null);
  await assert.rejects(
    resolveShortLink(new URL('https://musinsa.onelink.me/PvkC/x'), fn),
    isCode('SHORT_LINK_FAILED'),
  );
});

test('Location이 상품 페이지가 아니면 NOT_PRODUCT_PAGE', async () => {
  const { fn } = fakeFetch(302, 'https://www.musinsa.com/main/musinsa/ranking');
  await assert.rejects(
    resolveShortLink(new URL('https://musinsa.onelink.me/PvkC/x'), fn),
    isCode('NOT_PRODUCT_PAGE'),
  );
});

test('네트워크 오류는 SHORT_LINK_FAILED', async () => {
  const failing = async () => {
    throw new TypeError('fetch failed');
  };
  await assert.rejects(
    resolveShortLink(new URL('https://29cm.onelink.me/1/x'), failing),
    isCode('SHORT_LINK_FAILED'),
  );
});

test('짧은 링크 주소 판별', () => {
  assert.equal(isShortLink(new URL('https://MUSINSA.onelink.me/a/b')), true);
  assert.equal(isShortLink(new URL('https://www.musinsa.com/products/1')), false);
});
