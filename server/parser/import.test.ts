import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildImport, checkPagePayload, cleanColor, guessCategory, resolveProductRef } from './import.ts';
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
  assert.equal(guessCategory('어스 > 더 나은 소재 > 남성의류', '멘즈 라이트웨이트 신칠라 스냅-티 풀오버'), 'top');
  assert.equal(guessCategory(undefined, '보아 플리스 자켓'), 'outer');
  // 플리스·패딩은 소재 이름이라 바지에도 붙는다
  assert.equal(guessCategory(undefined, '폴라텍 플리스 더블니 팬츠 Grey'), 'bottom');
  assert.equal(guessCategory(undefined, '경량 패딩 바지'), 'bottom');
  assert.equal(guessCategory(undefined, '플리스 집업'), 'outer');
  assert.equal(guessCategory(undefined, '데님 재킷'), 'outer');
  assert.equal(guessCategory('상의 > 셔츠/블라우스', '오버핏 데님 셔츠'), 'top');
  assert.equal(guessCategory('바지 > 데님 팬츠', '와이드 데님 팬츠'), 'bottom');
  assert.equal(guessCategory(undefined, '와이드 데님 인디고'), 'bottom');
  assert.equal(guessCategory(undefined, '스니커즈'), 'other');
  // 이름에 옷 이름이 섞여도 소품은 쇼핑몰 카테고리를 따른다
  assert.equal(guessCategory('모자 > 비니', '케이블 니트 비니'), 'other');
  assert.equal(guessCategory('신발 > 스니커즈', '하이탑 스니커즈'), 'other');
  assert.equal(guessCategory('소품 > 양말/레그웨어', '니트 삭스'), 'other');
});

// 2026-12-13에 서버에서 받은 29CM 상품 페이지 모양을 줄여서 만든 HTML
const cm29Html = `<!DOCTYPE html><html><head>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[]}</script>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","@id":"urn:29cm:product:4383477","name":"오니츠카 타이거 여성 그래픽 반팔 티셔츠","brand":{"@type":"Brand","name":"오니츠카 타이거"},"category":"여성의류 > 상의 > 반소매 티셔츠","image":[{"@type":"ImageObject","contentUrl":"https://img.29cm.co.kr/item/202611/a.jpg"}],"offers":{"@type":"Offer","price":150000,"priceCurrency":"KRW"},"url":"https://www.29cm.co.kr/products/4383477"}</script>
</head><body><script>self.__next_f.push([1,"5b:{\\"optionItemName\\":\\"사이즈\\",\\"optionItemValue\\":\\"00S\\"}\\n5c:{\\"optionItemName\\":\\"사이즈\\",\\"optionItemValue\\":\\"00M\\"}"])</script></body></html>`;

test('29CM 링크만 오면 서버가 29CM 페이지를 받아 "ready"', async () => {
  const calls: { url: string; redirect?: RequestRedirect }[] = [];
  const fetchFn = async (u: URL, init: RequestInit) => {
    calls.push({ url: u.href, redirect: init.redirect });
    return new Response(cm29Html, { status: 200, headers: { 'content-type': 'text/html' } });
  };
  const { product, selectedSize } = await buildImport(
    { url: 'https://www.29cm.co.kr/products/4383477?utm_source=share', selectedSize: '00M' },
    fetchFn,
  );
  // 페이지에 색상이 없으면 옵션 목록을 한 번 더 받는다. 그 응답을 못 읽어도 담기는 된다
  assert.deepEqual(calls, [
    { url: 'https://www.29cm.co.kr/products/4383477', redirect: 'manual' },
    { url: 'https://bff-api.29cm.co.kr/api/v6/product-detail/4383477/options', redirect: 'manual' },
  ]);
  assert.equal(product.info_status, 'ready');
  assert.equal(product.name, '오니츠카 타이거 여성 그래픽 반팔 티셔츠');
  assert.equal(product.brand, '오니츠카 타이거');
  assert.equal(product.price, 150000);
  assert.equal(product.category, 'top');
  assert.deepEqual(product.images, ['https://img.29cm.co.kr/item/202611/a.jpg']);
  assert.deepEqual(product.options, ['00S', '00M']);
  assert.equal(product.size_table, null);
  assert.equal(selectedSize, '00M');
});

test('29CM 페이지를 못 읽으면 담기는 실패하지 않고 "정보 대기 중"', async () => {
  const cases: (() => Promise<Response>)[] = [
    noNetwork,
    async () => new Response(null, { status: 302, headers: { location: 'https://www.29cm.co.kr/login' } }),
    async () => new Response('<html>점검 중</html>', { status: 200 }),
    // 다른 상품 정보가 들어 있는 페이지
    async () => new Response(cm29Html.replaceAll('4383477', '1111111'), { status: 200 }),
  ];
  for (const f of cases) {
    const { product } = await buildImport({ url: 'https://www.29cm.co.kr/products/4383477' }, f);
    assert.equal(product.info_status, 'pending');
    assert.equal(product.shop_product_id, '4383477');
  }
});

test('29CM에 없는 상품(404)이면 알려준다', async () => {
  await assert.rejects(
    buildImport({ url: 'https://www.29cm.co.kr/products/3260913' }, async () => new Response('', { status: 404 })),
    isCode('NOT_PRODUCT_PAGE'),
  );
});

test('색상 목록: 두 개 이상일 때만 쓰고, 이상한 글자는 지운다', () => {
  const page = { name: '니트', brand: '', price: 1000, images: ['https://image.msscdn.net/a.jpg'], options: ['M'], sizeTable: null };
  assert.deepEqual(checkPagePayload({ ...page, colors: ['블랙', ' 네이비 ', '블랙', 3] }).colors, ['블랙', '네이비']);
  assert.equal(checkPagePayload({ ...page, colors: ['블랙'] }).colors, undefined);
  assert.equal(checkPagePayload(page).colors, undefined);
  assert.equal(cleanColor('블랙"\n{hem}'), '블랙 hem');
  assert.equal(cleanColor('가'.repeat(100)).length, 40);
});

test('29CM 링크: 페이지에 옵션이 없으면 옵션 목록에서 사이즈와 색상을 채운다', async () => {
  const sizes = [{ title: 'M' }, { title: 'L' }];
  const choices = { data: { layout: ['컬러', '사이즈'], list: [{ title: '블랙', list: sizes }, { title: '네이비', list: sizes }] } };
  const fetchFn = async (u: URL) =>
    u.hostname === 'bff-api.29cm.co.kr' ? Response.json(choices) : new Response(cm29Html.replace(/self\.__next_f[^<]*/, ''), { status: 200 });
  const { product, colors, selectedColor } = await buildImport({ url: 'https://www.29cm.co.kr/products/4383477' }, fetchFn);
  assert.equal(product.info_status, 'ready');
  assert.deepEqual(product.options, ['M', 'L']);
  assert.deepEqual(colors, ['블랙', '네이비']);
  assert.equal(selectedColor, undefined);
});

test('색상이 하나뿐인 옷은 고른 색을 저장하지 않는다', async () => {
  const page = { name: '니트', brand: '', price: 1000, images: ['https://image.msscdn.net/a.jpg'], options: ['M'], sizeTable: null };
  const url = 'https://www.29cm.co.kr/products/4383477';
  const add = (colors: string[], selectedColor: string) => buildImport({ url, selectedSize: 'M', selectedColor, page: { ...page, colors } }, noNetwork);
  assert.equal((await add(['블랙'], '블랙')).selectedColor, undefined);
  assert.equal((await add(['블랙', '네이비'], '네이비')).selectedColor, '네이비');
});
