// 2026-12-13에 무신사·29CM 상품 화면에서 본 모양 그대로 만든 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { basicsFromLd, buildSizeTable, findProductLd, isSameProduct, parseCm, sizeOfCombined, sizesOrTable } from './page-read.ts';
import { cm29Colors, cm29ColorsFromApi, cm29Images, cm29Options, cm29OptionsFromApi } from './cm29.ts';

test('숫자 읽기', () => {
  assert.equal(parseCm(' 112 '), 112);
  assert.equal(parseCm('40.5'), 40.5);
  assert.equal(parseCm('70cm'), 70);
  assert.equal(parseCm('사이즈를 직접 입력해주세요'), null);
  assert.equal(parseCm(''), null);
});

test('무신사 실측표: 숫자 줄 + 위쪽 사이즈 이름', () => {
  const headers = ['1\n총장', '2\n허리단면', '3\n엉덩이단면', '4\n허벅지단면', '5\n밑위', '6\n밑단단면'];
  const rows = [
    ['사이즈를 직접 입력해주세요'],
    ['112', '37', '54', '36', '40', '23'],
    ['113', '39', '56', '37', '40.5', '24'],
    ['114', '41', '58', '38', '41', '25'],
    ['115', '43', '60', '39', '41.5', '26'],
  ];
  const t = buildSizeTable(headers, rows, ['S', 'M', 'L', 'XL']);
  assert.ok(t);
  assert.deepEqual(
    t.rows.map((r) => r.size),
    ['S', 'M', 'L', 'XL'],
  );
  assert.deepEqual(t.rows[1].measurements[0], { name: '총장', value: 113 });
  assert.deepEqual(t.rows[1].measurements[1], { name: '허리단면', value: 39, basis: 'flat' });
  assert.equal(t.rows[1].measurements[4].value, 40.5);
});

test('일반 실측표: 첫 칸이 사이즈 이름', () => {
  const t = buildSizeTable(
    ['사이즈', '총장', '가슴둘레'],
    [
      ['S', '70', '100'],
      ['M', '72', '104'],
      ['', '', ''],
    ],
  );
  assert.deepEqual(t, {
    unit: 'cm',
    rows: [
      { size: 'S', measurements: [{ name: '총장', value: 70 }, { name: '가슴둘레', value: 100, basis: 'circumference' }] },
      { size: 'M', measurements: [{ name: '총장', value: 72 }, { name: '가슴둘레', value: 104, basis: 'circumference' }] },
    ],
  });
});

// 2026-12-14 무신사 5638946 (DD 재킷): 측정 안 한 칸은 "-", 맨 위에 "내 사이즈" 입력 줄이 낌
test('무신사 실측표: "-" 칸은 빼고 읽는다', () => {
  const headers = ['1\n총장', '2\n어깨너비', '3\n가슴단면', '4\n소매길이', '5\n밑단단면'];
  const rows = [
    ['사이즈를 직접 입력해주세요'],
    ['60', '46', '55.5', '62.5', '-'],
    ['63', '49.5', '61.5', '64', '-'],
    ['66', '53', '67.5', '65.5', '-'],
  ];
  const t = buildSizeTable(headers, rows, ['1', '2', '3']);
  assert.ok(t);
  assert.deepEqual(
    t.rows.map((r) => r.size),
    ['1', '2', '3'],
  );
  assert.deepEqual(t.rows[1].measurements, [
    { name: '총장', value: 63 },
    { name: '어깨너비', value: 49.5 },
    { name: '가슴단면', value: 61.5, basis: 'flat' },
    { name: '소매길이', value: 64 },
  ]);
});

test('일반 실측표: "-" 칸은 빼고, 숫자가 하나도 없는 줄은 버린다', () => {
  const t = buildSizeTable(
    ['사이즈', '총장', '가슴둘레'],
    [
      ['S', '70', '-'],
      ['M', '-', '-'],
    ],
  );
  assert.deepEqual(t, { unit: 'cm', rows: [{ size: 'S', measurements: [{ name: '총장', value: 70 }] }] });
});

// 2026-12-20 29CM 4044692 (바지): 머리 줄이 사이즈, 첫 칸이 항목 이름
test('뒤집힌 실측표: 숫자 사이즈도 사이즈별로 읽는다', () => {
  const t = buildSizeTable(
    ['', '1', '2'],
    [
      ['총길이', '107.0', '108.0'],
      ['허리 너비', '37.5', '-'],
      ['밑위 너비', '33.5', '34.0'],
    ],
  );
  assert.deepEqual(t, {
    unit: 'cm',
    rows: [
      { size: '1', measurements: [{ name: '총길이', value: 107 }, { name: '허리 너비', value: 37.5 }, { name: '밑위 너비', value: 33.5 }] },
      { size: '2', measurements: [{ name: '총길이', value: 108 }, { name: '밑위 너비', value: 34 }] },
    ],
  });
});

test('일반 실측표: 사이즈 이름이 숫자여도 읽는다', () => {
  const t = buildSizeTable(
    ['사이즈명 (cm)', '총길이', '허리 너비'],
    [
      ['28', '103', '37'],
      ['30', '104', '39'],
    ],
  );
  assert.deepEqual(t?.rows.map((r) => [r.size, r.measurements[0].value, r.measurements[1].value]), [
    ['28', 103, 37],
    ['30', 104, 39],
  ]);
});

test('사이즈 칸이 없는 표는 첫 번째 실측을 사이즈로 읽지 않는다', () => {
  assert.equal(buildSizeTable(['총장', '허리단면'], [['103', '37']]), null);
});

test('소재 안내 표는 실측표로 읽지 않는다', () => {
  const rows = [
    ['치수', '상세 페이지 참고'],
    ['제조연월', '202610'],
  ];
  assert.equal(buildSizeTable(['제품 소재', '상세 페이지 참고'], rows), null);
});

test('읽을 줄이 없으면 null', () => {
  assert.equal(buildSizeTable(['', '', ''], [['', '', '']]), null);
});

test('JSON-LD @graph에서 상품 정보', () => {
  const ld = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'BreadcrumbList', itemListElement: [] },
      {
        '@type': 'Product',
        name: '다잉 코튼 백 로고 와이드 카고 팬츠[블랙]',
        brand: { '@type': 'Brand', name: '스켈리웩', alternateName: 'SCALLYWAG' },
        category: '바지 > 코튼 팬츠',
        image: [
          'https://image.msscdn.net/images/goods_img/20261104/7708109/7708109_1_500.jpg',
          'https://image.msscdn.net/images/goods_img/20261104/7708109/7708109_1_500.jpg',
        ],
        offers: { '@type': 'Offer', price: 59000 },
        url: 'https://www.musinsa.com/products/7708109',
      },
    ],
  });
  const p = findProductLd(['깨진 글자', ld]);
  assert.ok(p);
  const b = basicsFromLd(p);
  assert.equal(b.brand, '스켈리웩');
  assert.equal(b.price, 59000);
  assert.equal(b.images.length, 1);
  assert.equal(b.categoryText, '바지 > 코튼 팬츠');
  assert.ok(isSameProduct(b.idText, '7708109'));
  assert.ok(!isSameProduct(b.idText, '770810'));
});

test('29CM JSON-LD 이미지 객체', () => {
  const b = basicsFromLd({
    '@type': 'Product',
    name: '그래픽 반팔 티셔츠',
    brand: { name: '오니츠카 타이거' },
    image: [{ '@type': 'ImageObject', contentUrl: 'https://img.29cm.co.kr/item/202611/a.jpg' }],
    offers: { price: 150000 },
    '@id': 'urn:29cm:product:4383477',
  });
  assert.deepEqual(b.images, ['https://img.29cm.co.kr/item/202611/a.jpg']);
  assert.ok(isSameProduct(b.idText, '4383477'));
});

test('29CM 옵션: 스크립트 글자에서 사이즈 값', () => {
  const script =
    'self.__next_f.push([1,"5b:{\\"optionId\\":57513196,\\"isSoldOut\\":false,\\"optionName\\":\\"[사이즈]00S\\",\\"optionItemName\\":\\"사이즈\\",\\"optionItemValue\\":\\"00S\\"}\\n' +
    '5c:{\\"optionId\\":57513197,\\"optionItemName\\":\\"사이즈\\",\\"optionItemValue\\":\\"00M\\"}"])';
  // 같은 정보가 두 번 들어 있어도 한 번만
  assert.deepEqual(cm29Options([script, script]), ['00S', '00M']);
  assert.deepEqual(cm29Options(['아무것도 없음']), []);
});

// 12/18 실제 29CM 상품 3개의 옵션 응답을 줄인 것
const option = (title: string, list: unknown[] = []) => ({ key: title, title, list });

test('29CM 옵션 응답: 컬러 다음에 사이즈를 고르는 상품', () => {
  const json = {
    result: 'SUCCESS',
    data: {
      layout: ['컬러', '사이즈'],
      list: [
        option('(논기모)백멜란지(White Melange)', [option('M'), option('L'), option('XL')]),
        option('(기모)블랙(Black)', [option('M'), option('L'), option('XL'), option('2XL')]),
      ],
    },
  };
  assert.deepEqual(cm29OptionsFromApi(json), ['M', 'L', 'XL', '2XL']);
});

test('29CM 옵션 응답: 사이즈 다음에 다른 것을 고르는 상품', () => {
  const json = {
    data: {
      layout: ['SIZE', '선물하기'],
      list: [option('36(S)', [option('선택 안 함')]), option('38(M)', [option('선택 안 함')])],
    },
  };
  assert.deepEqual(cm29OptionsFromApi(json), ['36(S)', '38(M)']);
});

test('29CM 옵션: 컬러와 사이즈가 한 옵션으로 묶인 상품 (COLOR:SIZE)', () => {
  const script =
    'self.__next_f.push([1,"6d:{\\"optionItemName\\":\\"COLOR:SIZE\\",\\"optionItemValue\\":\\"블랙:M\\"}\\n' +
    '6e:{\\"optionItemName\\":\\"COLOR:SIZE\\",\\"optionItemValue\\":\\"브라운:M\\"}\\n' +
    '6f:{\\"optionItemName\\":\\"COLOR:SIZE\\",\\"optionItemValue\\":\\"블랙:XXL\\"}"])';
  assert.deepEqual(cm29Options([script]), ['M', 'XXL']);
  const json = { data: { layout: ['COLOR:SIZE'], list: [option('블랙:M'), option('블랙:L'), option('브라운:M')] } };
  assert.deepEqual(cm29OptionsFromApi(json), ['M', 'L']);
  assert.equal(sizeOfCombined('SIZE:COLOR', '95:블랙'), '95');
  assert.equal(sizeOfCombined('COLOR:SIZE', '블랙'), null);
  assert.equal(sizeOfCombined('사이즈', 'M'), null);
});

test('29CM 옵션 응답: 사이즈 단계가 없거나 모양이 다르면 빈 목록', () => {
  assert.deepEqual(cm29OptionsFromApi({ data: { layout: ['색상'], list: [option('블랙')] } }), ['블랙']);
  assert.deepEqual(cm29OptionsFromApi({ data: { layout: ['색상', '각인'], list: [option('블랙')] } }), []);
  assert.deepEqual(cm29OptionsFromApi({ result: 'FAIL' }), []);
  assert.deepEqual(cm29OptionsFromApi(null), []);
  assert.deepEqual(cm29OptionsFromApi({ data: { layout: ['사이즈'], list: 'x' } }), []);
});

test('사이즈 목록이 비면 실측표의 사이즈로 채운다 (29CM 컬러+사이즈 상품)', () => {
  const table = {
    unit: 'cm' as const,
    rows: [
      { size: 'S', measurements: [{ name: '총길이', value: 50 }] },
      { size: 'M', measurements: [{ name: '총길이', value: 51 }] },
    ],
  };
  assert.deepEqual(sizesOrTable([], table), ['S', 'M']);
  // 목록이 있으면 그대로 (실측표에 없는 사이즈도 살 수 있음)
  assert.deepEqual(sizesOrTable(['S', 'M', 'L'], table), ['S', 'M', 'L']);
  assert.deepEqual(sizesOrTable([], null), []);
});

test('29CM 옵션 응답에서 색상 이름을 읽는다', () => {
  const two = { data: { layout: ['컬러', '사이즈'], list: [option('(기모)블랙(Black)', [option('M')]), option('네이비', [option('M')])] } };
  assert.deepEqual(cm29ColorsFromApi(two), ['(기모)블랙(Black)', '네이비']);
  const joined = { data: { layout: ['COLOR:SIZE'], list: [option('블랙:M'), option('블랙:L'), option('브라운:M')] } };
  assert.deepEqual(cm29ColorsFromApi(joined), ['블랙', '브라운']);
  assert.deepEqual(cm29ColorsFromApi({ data: { layout: ['사이즈'], list: [option('M')] } }), []);
  // 옵션이 하나뿐이면 사이즈 자리에 들어가므로 색상에 또 넣지 않는다
  assert.deepEqual(cm29ColorsFromApi({ data: { layout: ['컬러'], list: [option('블랙'), option('네이비')] } }), []);
  assert.deepEqual(cm29ColorsFromApi({ data: { layout: ['컬러/사이즈'], list: [option('블랙/M'), option('네이비/M')] } }), []);
  assert.deepEqual(cm29ColorsFromApi(null), []);
});

test('29CM 페이지 안 옵션에서 색상을 읽는다 (링크로 담을 때)', () => {
  const pair = (name: string, value: string) => `{\\"optionItemName\\":\\"${name}\\",\\"optionItemValue\\":\\"${value}\\"}`;
  assert.deepEqual(cm29Colors([[pair('COLOR:SIZE', '블랙:M'), pair('COLOR:SIZE', '블랙:L'), pair('COLOR:SIZE', '네이비:M')].join()]), ['블랙', '네이비']);
  assert.deepEqual(cm29Colors([[pair('컬러', '블랙'), pair('컬러', '네이비'), pair('사이즈', 'M')].join()]), ['블랙', '네이비']);
  assert.deepEqual(cm29Colors([[pair('컬러', '블랙'), pair('컬러', '네이비')].join()]), []);
  assert.deepEqual(cm29Colors([pair('사이즈', 'M')]), []);
  assert.deepEqual(cm29Colors([]), []);
});

test('29CM 사진: JSON-LD에 없는 색상 사진까지 모으고, 다른 상품 목록은 읽지 않는다', () => {
  const item = (n: number) => `{\\"imageUrl\\":\\"/item/2026/${n}.jpg\\",\\"itemImageMapping\\":[{\\"imageUrl\\":\\"/item/2026/${n}.jpg\\"}]}`;
  const list = (...ns: number[]) => `\\"itemImages\\":[${ns.map(item).join(',')}],\\"imageUrl\\":\\"/item/2026/99.jpg\\"`;
  const url = (n: number) => `https://img.29cm.co.kr/item/2026/${n}.jpg`;
  const known = [url(1), url(2)];
  assert.deepEqual(cm29Images([list(7, 8), list(1, 2, 3, 4)], known), [1, 2, 3, 4].map(url));
  assert.deepEqual(cm29Images([list(7, 8)], known), known);
  assert.deepEqual(cm29Images(['\\"itemImages\\":[{\\"imageUrl'], known), known);
  assert.deepEqual(cm29Images([], known), known);
});
