import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPastedText, sharedText } from './paste.ts';

test('무신사 상품 링크는 상품 번호까지 안다', () => {
  assert.deepEqual(checkPastedText('https://www.musinsa.com/products/4651355'), {
    ok: true,
    shop: 'musinsa',
    productId: '4651355',
  });
});

test('앱 공유 문구 안의 29CM 링크를 찾는다', () => {
  const r = checkPastedText('[29CM] 50s EMBROIDERED T-SHIRT https://www.29cm.co.kr/products/3191643 지금 확인해 보세요!');
  assert.deepEqual(r, { ok: true, shop: '29cm', productId: '3191643' });
});

test('짧은 링크는 쇼핑몰만 알고 상품 번호는 서버가 푼다', () => {
  assert.deepEqual(checkPastedText('https://29cm.onelink.me/1080201211/uevwif61'), { ok: true, shop: '29cm' });
  assert.deepEqual(checkPastedText('무신사에서 보기 https://musinsa.onelink.me/PvkC/x6sgm0gi'), {
    ok: true,
    shop: 'musinsa',
  });
});

test('빈 글, 링크 없는 글은 안내한다', () => {
  assert.equal(checkPastedText('   ').ok, false);
  const r = checkPastedText('바지 좋다');
  assert.equal(r.ok, false);
  assert.match(!r.ok ? r.message : '', /링크를 찾지 못했어요/);
});

test('쇼핑몰이지만 상품 페이지가 아닌 링크', () => {
  const r = checkPastedText('https://www.musinsa.com/main');
  assert.equal(r.ok, false);
  assert.match(!r.ok ? r.message : '', /상품 페이지 링크가 아니에요/);
});

test('다른 쇼핑몰 링크', () => {
  const r = checkPastedText('https://www.coupang.com/vp/products/123');
  assert.equal(r.ok, false);
  assert.match(!r.ok ? r.message : '', /무신사와 29CM/);
});

test('공유로 받은 제목·글·링크를 합친다 (같은 값은 한 번만)', () => {
  assert.equal(
    sharedText({ title: '[무신사] 바지', text: '[무신사] 바지', url: 'https://musinsa.onelink.me/PvkC/a' }),
    '[무신사] 바지 https://musinsa.onelink.me/PvkC/a',
  );
  assert.equal(sharedText({}), '');
});
