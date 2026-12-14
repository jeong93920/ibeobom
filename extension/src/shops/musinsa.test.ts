// 2026-12-13에 무신사 상품 화면에서 본 모양 그대로 만든 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { musinsaOptions } from './musinsa.ts';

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
