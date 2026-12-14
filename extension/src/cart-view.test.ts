import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixUrl, toPanelItem, type ApiCartItem } from './cart-view.ts';

const base: ApiCartItem = {
  id: 'c1',
  selected_size: 'M',
  overrides: {},
  needs_fix: [],
  product: {
    url: 'https://www.29cm.co.kr/products/3191643',
    name: '50s EMBROIDERED T-SHIRT',
    brand: '튜드먼트',
    price: 31500,
    images: ['https://img.29cm.co.kr/a.jpg', 'https://img.29cm.co.kr/b.jpg'],
    category: 'top',
    size_table: { unit: 'cm', rows: [{ size: 'M', measurements: [{ name: '총장', value: 68 }] }] },
    info_status: 'ready',
  },
};

test('정보가 다 있는 옷', () => {
  assert.deepEqual(toPanelItem(base), {
    id: 'c1',
    name: '50s EMBROIDERED T-SHIRT',
    brand: '튜드먼트',
    image: 'https://img.29cm.co.kr/a.jpg',
    size: 'M',
    url: 'https://www.29cm.co.kr/products/3191643',
    missing: '',
  });
});

test('사용자가 고친 이름·이미지를 웹사이트와 똑같이 쓴다', () => {
  const r = toPanelItem({
    ...base,
    overrides: { imageUrl: 'https://img.29cm.co.kr/b.jpg' },
  });
  assert.equal(r.image, 'https://img.29cm.co.kr/b.jpg');
});

test('링크만 담은 무신사 옷은 비어 있는 정보를 알려 준다', () => {
  const r = toPanelItem({
    ...base,
    selected_size: '',
    product: { ...base.product, name: '정보 대기 중', brand: '', images: [], category: 'other', size_table: null, info_status: 'pending' },
  });
  assert.equal(r.image, null);
  assert.equal(r.missing, '상품 이름, 옷 종류, 입힐 이미지, 사이즈, 실측');
});

test('정보 채우기 주소', () => {
  assert.equal(fixUrl('http://localhost:3000', 'c1'), 'http://localhost:3000/cart/c1/fix?back=/cart');
});
