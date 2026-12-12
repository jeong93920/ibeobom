import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildImport, guessCategory, resolveProductRef } from './import.ts';
import { ImportError } from './types.ts';

const isCode = (code: string) => (e: unknown) => e instanceof ImportError && e.code === code;

// 네트워크에 나가면 실패하는 fetch. "쇼핑몰에 요청하지 않는다"를 확인할 때 쓴다.
const noNetwork = async (): Promise<Response> => {
  throw new Error('네트워크 요청이 일어나면 안 됨');
};

const musinsaPage = {
  name: '다잉 코튼 백 로고 와이드 카고 팬츠[블랙]',
  brand: '스켈리웩',
  price: 59000,
  images: [
    'https://image.msscdn.net/images/goods_img/20260101/7708109/7708109_1_500.jpg',
    'https://evil.example.com/a.jpg',
  ],
  categoryText: '바지 > 카고 팬츠',
  options: ['S', 'M', ' L ', ''],
  sizeTable: {
    unit: 'cm',
    rows: [
      { size: 'S', measurements: [{ name: '총장', value: 112 }, { name: '허리단면', value: 37 }] },
      { size: 'M', measurements: [{ name: '총장', value: 113 }, { name: '허리단면', value: 39 }] },
    ],
  },
};

test('무신사 링크만 오면 "정보 대기 중"으로 담고 무신사에는 요청하지 않는다', async () => {
  const { product, selectedSize } = await buildImport(
    { url: 'https://www.musinsa.com/products/6930826?af_referrer_customer_id=someone' },
    noNetwork,
  );
  assert.equal(product.info_status, 'pending');
  assert.equal(product.shop, 'musinsa');
  assert.equal(product.shop_product_id, '6930826');
  assert.equal(product.url, 'https://www.musinsa.com/products/6930826');
  assert.deepEqual(product.images, []);
  assert.equal(selectedSize, '');
  assert.ok(!JSON.stringify(product).includes('someone'));
});

test('29CM 링크만 와도 지금은 "정보 대기 중" (#8에서 서버 수집 연결)', async () => {
  const { product } = await buildImport({ url: 'https://www.29cm.co.kr/products/4136312' }, noNetwork);
  assert.equal(product.info_status, 'pending');
  assert.equal(product.shop, '29cm');
});

test('확장 프로그램이 화면 정보를 보내면 "ready"', async () => {
  const { product, selectedSize } = await buildImport({
    url: 'https://www.musinsa.com/products/7708109',
    page: musinsaPage,
    selectedSize: ' M ',
  });
  assert.equal(product.info_status, 'ready');
  assert.equal(product.name, musinsaPage.name);
  assert.equal(product.category, 'bottom');
  assert.equal(selectedSize, 'M');
  // 쇼핑몰 이미지 서버가 아닌 주소는 버림
  assert.deepEqual(product.images, [musinsaPage.images[0]]);
  // 빈 옵션은 버리고 앞뒤 공백 정리
  assert.deepEqual(product.options, ['S', 'M', 'L']);
  assert.equal(product.size_table?.rows.length, 2);
});

test('화면 정보가 이상하면 INVALID_PAGE_DATA', async () => {
  const url = 'https://www.musinsa.com/products/7708109';
  await assert.rejects(buildImport({ url, page: { ...musinsaPage, name: '' } }), isCode('INVALID_PAGE_DATA'));
  await assert.rejects(
    buildImport({ url, page: { ...musinsaPage, images: ['https://evil.example.com/a.jpg'] } }),
    isCode('INVALID_PAGE_DATA'),
  );
  await assert.rejects(
    buildImport({ url, page: { ...musinsaPage, sizeTable: { unit: 'inch', rows: [] } } }),
    isCode('INVALID_PAGE_DATA'),
  );
  await assert.rejects(
    buildImport({
      url,
      page: { ...musinsaPage, sizeTable: { unit: 'cm', rows: [{ size: 'S', measurements: [{ name: '총장', value: 'x' }] }] } },
    }),
    isCode('INVALID_PAGE_DATA'),
  );
});

test('요청 형식 오류', async () => {
  await assert.rejects(buildImport(null), isCode('INVALID_REQUEST'));
  await assert.rejects(buildImport({}), isCode('INVALID_REQUEST'));
  await assert.rejects(buildImport({ url: '   ' }), isCode('INVALID_REQUEST'));
});

test('지원하지 않는 쇼핑몰, 상품이 아닌 페이지', async () => {
  await assert.rejects(resolveProductRef('https://www.coupang.com/vp/products/1', noNetwork), isCode('UNSUPPORTED_SHOP'));
  await assert.rejects(resolveProductRef('https://www.musinsa.com/main/musinsa/ranking', noNetwork), isCode('NOT_PRODUCT_PAGE'));
});

test('짧은 링크는 onelink.me에 한 번만 요청', async () => {
  const calls: string[] = [];
  const fetchFn = async (u: URL) => {
    calls.push(u.hostname);
    return new Response(null, { status: 301, headers: { location: 'https://www.musinsa.com/products/6930826' } });
  };
  const ref = await resolveProductRef('공유 https://musinsa.onelink.me/PvkC/x6sgm0gi', fetchFn);
  assert.equal(ref.productId, '6930826');
  assert.deepEqual(calls, ['musinsa.onelink.me']);
});

test('카테고리 추정', () => {
  assert.equal(guessCategory('상의 > 반소매 티셔츠', ''), 'top');
  assert.equal(guessCategory('아우터 > 코트', ''), 'outer');
  assert.equal(guessCategory(undefined, '울 블렌드 저지 셋업 팬츠'), 'bottom');
  assert.equal(guessCategory(undefined, '스니커즈'), 'other');
});
