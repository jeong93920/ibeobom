import { test } from 'node:test';
import assert from 'node:assert/strict';
import { failureFromError, failuresFromImport } from './failures.ts';
import { buildImport } from './import.ts';
import { ImportError } from './types.ts';

const page = {
  name: '코튼 반팔 티셔츠',
  brand: '브랜드',
  price: 39000,
  images: ['https://image.msscdn.net/a.jpg'],
  categoryText: '상의 > 반소매 티셔츠',
  options: ['M', 'L'],
  sizeTable: { unit: 'cm' as const, rows: [{ size: 'M', measurements: [{ name: '총장', value: 70 }] }] },
};

const reasons = (r: { stage: string; reason: string }[]) => r.map((f) => `${f.stage}: ${f.reason}`);

test('확장 프로그램이 다 읽었으면 남길 것이 없다', async () => {
  const r = await buildImport({ url: 'https://www.musinsa.com/products/123', page });
  assert.deepEqual(failuresFromImport(r), []);
});

test('무신사 링크만 받으면 link 단계로 남긴다 (원래 링크는 남기지 않음)', async () => {
  const r = await buildImport({ url: 'https://www.musinsa.com/products/123?af_referrer_customer_id=someone' });
  const f = failuresFromImport(r);
  assert.deepEqual(f, [{ shop: 'musinsa', shop_product_id: '123', stage: 'link', reason: '링크만 받음 (무신사는 서버가 읽지 않음)' }]);
  assert.ok(!JSON.stringify(f).includes('someone'));
});

test('확장 프로그램이 화면을 못 읽어 링크만 보냈으면 extension 단계로 이유와 함께 남긴다', async () => {
  const r = await buildImport({ url: 'https://www.musinsa.com/products/123', readError: '상품 이름을 찾지 못했어요.' });
  assert.deepEqual(reasons(failuresFromImport(r)), ['extension: 화면 읽기 실패: 상품 이름을 찾지 못했어요.']);
});

test('서버가 29CM 페이지를 못 읽으면 server_fetch 단계로 남긴다', async () => {
  const fail = (async () => new Response('', { status: 503 })) as unknown as typeof fetch;
  const r = await buildImport({ url: 'https://www.29cm.co.kr/products/456' }, fail);
  assert.equal(r.product.info_status, 'pending');
  const f = failuresFromImport(r);
  assert.equal(f.length, 1);
  assert.equal(f[0].stage, 'server_fetch');
  assert.match(f[0].reason, /^29CM 페이지 읽기 실패: /);
});

test('사이즈 목록이 비어도 실측표가 있으면 그 사이즈로 채우고 실패로 남기지 않는다', async () => {
  const r = await buildImport({
    url: 'https://www.29cm.co.kr/products/3191643',
    page: { ...page, options: [], sizeTable: { unit: 'cm', rows: [{ size: 'S', measurements: [{ name: '총길이', value: 50 }] }, { size: 'M', measurements: [{ name: '총길이', value: 51 }] }] } },
  });
  assert.deepEqual(r.product.options, ['S', 'M']);
  assert.deepEqual(failuresFromImport(r), []);
});

test('읽었지만 빠진 정보도 남긴다', async () => {
  const r = await buildImport({
    url: 'https://www.29cm.co.kr/products/456',
    page: { ...page, categoryText: undefined, name: '무언가', options: [], sizeTable: null },
  });
  assert.deepEqual(reasons(failuresFromImport(r)), [
    'extension: 사이즈 목록 없음',
    'extension: 실측표 없음',
    'extension: 옷 종류를 못 정함',
  ]);
});

test('담기 오류도 남기되 요청 형식 오류는 남기지 않는다', () => {
  assert.equal(failureFromError(new ImportError('INVALID_REQUEST', '요청 형식이 올바르지 않아요.')), null);
  assert.deepEqual(failureFromError(new ImportError('UNSUPPORTED_SHOP', '지금은 무신사와 29CM 상품만 담을 수 있어요.')), {
    shop: 'unknown',
    shop_product_id: null,
    stage: 'link',
    reason: 'UNSUPPORTED_SHOP: 지금은 무신사와 29CM 상품만 담을 수 있어요.',
  });
  assert.equal(failureFromError(new ImportError('INVALID_PAGE_DATA', '실측표 형식이 올바르지 않아요.'))?.stage, 'extension');
});
