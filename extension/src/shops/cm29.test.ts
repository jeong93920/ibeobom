import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read29cmOptions } from './cm29.ts';

test('29CM 옵션 목록은 상품마다 한 번만 받는다', async () => {
  const urls: string[] = [];
  const choices = { sizes: ['M', 'L'], colors: [] };
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL) => {
    urls.push(String(url));
    const json = { data: { layout: ['사이즈'], list: [{ title: 'M' }, { title: 'L' }] } };
    return new Response(JSON.stringify(json), { status: 200 });
  }) as typeof fetch;
  try {
    // 실측표를 기다리며 같은 상품을 여러 번 읽는 경우
    const reads = await Promise.all([read29cmOptions('111'), read29cmOptions('111'), read29cmOptions('111')]);
    assert.deepEqual(reads, [choices, choices, choices]);
    assert.deepEqual(await read29cmOptions('222'), choices);
    assert.equal(urls.length, 2);
  } finally {
    globalThis.fetch = realFetch;
  }
});
