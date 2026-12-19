import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addPathFor, checkPastedText } from '../../../../server/parser/paste.ts';
import { afterLoginCookie, afterLoginPath } from './after-login.ts';

const valueOf = (cookie: string) => decodeURIComponent(cookie.split(';')[0].split('=')[1]);

test('공유한 링크가 로그인한 뒤에도 남는다', () => {
  const next = addPathFor('[무신사] 와이드 카고 팬츠 https://www.musinsa.com/products/7708109?a=1&b=2 확인해 보세요.');
  const back = afterLoginPath(valueOf(afterLoginCookie(next, true)));
  const url = new URL(back, 'http://localhost').searchParams.get('url')!;
  assert.equal(back.startsWith('/add?url='), true);
  assert.deepEqual(checkPastedText(url), { ok: true, shop: 'musinsa', productId: '7708109' });
});

test('링크 없이 왔으면 빈 담기 화면으로 돌아간다', () => {
  assert.equal(addPathFor(''), '/add');
});

test('돌아갈 화면이 없으면 예전 쿠키를 지우고 첫 화면으로 간다', () => {
  assert.match(afterLoginCookie(null, false), /^after_login=; .*Max-Age=0/);
  assert.equal(afterLoginPath(undefined), '/');
});

test('다른 사이트 주소로는 보내지 않는다', () => {
  for (const bad of ['https://evil.example', '//evil.example', '/.//evil.example']) {
    assert.match(afterLoginCookie(bad, false), /Max-Age=0/);
    assert.equal(afterLoginPath(bad), '/');
  }
});

test('https에서만 Secure를 붙인다', () => {
  assert.match(afterLoginCookie('/add', true), /Secure/);
  assert.doesNotMatch(afterLoginCookie('/add', false), /Secure/);
});
