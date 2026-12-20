// 2026-12-13에 무신사 상품 화면에서 본 모양 그대로 만든 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { musinsaColors, musinsaFinalPrice, musinsaOptions } from './musinsa.ts';

test('무신사 옵션: 사이즈 묶음만, 삭제된 값 제외', () => {
  const dehydrated = {
    queries: [
      { state: { data: { data: { category: { categoryDepth1Title: '바지' } } } } },
      {
        state: {
          data: {
            data: {
              basic: [
                { name: '색상', optionValues: [{ name: '블랙' }] },
                {
                  name: '사이즈',
                  optionValues: [{ name: 'S' }, { name: 'M' }, { name: 'L', isDeleted: true }, { name: 'XL' }],
                },
              ],
            },
          },
        },
      },
    ],
  };
  assert.deepEqual(musinsaOptions(dehydrated), ['S', 'M', 'XL']);
  assert.deepEqual(musinsaOptions(null), []);
});

test('무신사 가격: 할인 전 원가가 아니라 할인가를 읽는다', () => {
  const props = { meta: { data: { goodsNo: 5638946, goodsPrice: { normalPrice: 100000, finalPrice: 69000 } } } };
  assert.equal(musinsaFinalPrice(props, '5638946'), 69000);
  // 이전에 본 다른 상품의 값은 쓰지 않는다
  assert.equal(musinsaFinalPrice(props, '111'), null);
});

test('무신사 가격: 할인가가 없으면 null (JSON-LD 가격을 쓴다)', () => {
  assert.equal(musinsaFinalPrice({ meta: { data: { goodsPrice: {} } } }, '1'), null);
  assert.equal(musinsaFinalPrice({ meta: { data: { goodsPrice: { finalPrice: 0 } } } }, '1'), null);
  assert.equal(musinsaFinalPrice(undefined, '1'), null);
});

test('무신사 색상: 사이즈 묶음이 따로 있을 때만 읽는다', () => {
  const color = { name: '색상', optionValues: [{ name: '블랙' }, { name: '네이비' }] };
  assert.deepEqual(musinsaColors({ basic: [color, { name: '사이즈', optionValues: [{ name: 'M' }] }] }), ['블랙', '네이비']);
  assert.deepEqual(musinsaColors({ basic: [color] }), []);
  assert.deepEqual(musinsaColors(null), []);
});
