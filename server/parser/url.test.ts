import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractUrl, isSafePublicUrl, isShopHost, parseProductUrl } from './url.ts';
import { ImportError } from './types.ts';

test('공유 문구 안에서 링크만 꺼낸다', () => {
  const url = extractUrl('[무신사] 와이드 카고 팬츠 https://www.musinsa.com/products/7708109 확인해 보세요.');
  assert.equal(url.href, 'https://www.musinsa.com/products/7708109');
});

test('문장 끝 괄호와 마침표는 링크에서 뺀다', () => {
  const url = extractUrl('(https://www.29cm.co.kr/products/4136312).');
  assert.equal(url.href, 'https://www.29cm.co.kr/products/4136312');
});

test('링크가 없으면 INVALID_URL', () => {
  assert.throws(() => extractUrl('링크 없음'), (e) => e instanceof ImportError && e.code === 'INVALID_URL');
});

test('무신사 상품 주소에서 번호를 꺼내고 추적용 값은 버린다', () => {
  // 앱 공유 링크를 펼친 주소. af_referrer_* 에 공유한 사람의 아이디가 들어 있다.
  const ref = parseProductUrl(
    new URL(
      'https://www.musinsa.com/products/6930826?af_siteid=1&af_referrer_customer_id=someone&af_referrer_uid=1-2&shortlink=abc',
    ),
  );
  assert.deepEqual(ref, {
    shop: 'musinsa',
    productId: '6930826',
    canonicalUrl: 'https://www.musinsa.com/products/6930826',
  });
});

test('무신사 예전 주소도 같은 상품으로 본다', () => {
  for (const href of [
    'https://store.musinsa.com/app/goods/4651355',
    'https://m.musinsa.com/goods/4651355/',
  ]) {
    assert.equal(parseProductUrl(new URL(href))?.productId, '4651355');
  }
});

test('29CM 상품 주소와 예전 catalog 주소', () => {
  assert.equal(
    parseProductUrl(new URL('https://www.29cm.co.kr/products/4136312?utm_source=29cm_pdp_share'))
      ?.canonicalUrl,
    'https://www.29cm.co.kr/products/4136312',
  );
  assert.equal(parseProductUrl(new URL('https://product.29cm.co.kr/catalog/3931126'))?.shop, '29cm');
});

test('29CM 장바구니에 걸린 /product/catalog 주소', () => {
  assert.equal(
    parseProductUrl(new URL('https://www.29cm.co.kr/product/catalog/4136312'))?.canonicalUrl,
    'https://www.29cm.co.kr/products/4136312',
  );
});

test('상품 페이지가 아니면 null', () => {
  assert.equal(parseProductUrl(new URL('https://www.musinsa.com/main/musinsa/ranking')), null);
  assert.equal(parseProductUrl(new URL('https://www.example.com/products/1')), null);
});

test('쇼핑몰 주소 판별', () => {
  assert.equal(isShopHost('WWW.MUSINSA.COM'), true);
  assert.equal(isShopHost('musinsa.onelink.me'), false);
});

test('내부망·IP·http 주소는 막는다', () => {
  assert.equal(isSafePublicUrl(new URL('https://musinsa.onelink.me/PvkC/x')), true);
  for (const href of [
    'http://musinsa.onelink.me/a',
    'https://localhost/a',
    'https://127.0.0.1/a',
    'https://[::1]/a',
    'https://user:pw@example.com/a',
    'https://example.com:8443/a',
    'https://intranet/a',
  ]) {
    assert.equal(isSafePublicUrl(new URL(href)), false, href);
  }
});
