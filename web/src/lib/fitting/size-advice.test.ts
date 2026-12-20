import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromCart, type CartEntry } from './room-items.ts';
import { sizeAdvice } from './size-advice.ts';

const row = (size: string, length: number, width: number, name = '가슴단면') => ({
  size,
  measurements: [
    { name: '총장', value: length },
    { name, value: width, basis: 'flat' as const },
  ],
});
const item = (category: string, rows: ReturnType<typeof row>[] | null) =>
  fromCart({
    id: 'a',
    product_id: 'p',
    selected_size: 'M',
    overrides: {},
    product: {
      name: '옷',
      brand: '',
      category,
      images: [],
      size_table: rows && { unit: 'cm', rows },
      info_status: 'ready',
    },
  } satisfies CartEntry);
const knit = item('top', [row('M', 66, 52), row('L', 69, 55)]);

test('기준 옷과 가장 가까운 사이즈와, 고른 사이즈의 차이를 알려 준다', () => {
  assert.deepEqual(sizeAdvice(knit, 'M', { top: { length: 69, chest: 55.5 } }), {
    state: 'ok',
    sizes: ['L'],
    diff: '총장 −3cm · 가슴단면 −3.5cm',
    outer: false,
  });
});

test('상의 기준 옷에 총장만 있으면 추천하지 않고 무엇이 없는지 알려 준다', () => {
  assert.deepEqual(sizeAdvice(knit, 'L', { top: { length: 69 } }), {
    state: 'lacking',
    field: '가슴단면',
    diff: '총장 같음',
  });
});

test('하의는 하의 기준 옷이 없으면 등록하라고 한다', () => {
  const pants = item('bottom', [row('M', 100, 40, '허리단면')]);
  assert.deepEqual(sizeAdvice(pants, 'M', { top: { length: 69, chest: 55 } }), {
    state: 'needReference',
    kind: 'bottom',
  });
});

test('아우터는 상의 기준으로 비교했다고 표시한다', () => {
  const coat = item('outer', [row('M', 90, 58), row('L', 92, 61)]);
  const advice = sizeAdvice(coat, 'M', { top: { length: 69, chest: 55 } });
  assert.equal(advice?.state === 'ok' && advice.outer, true);
});

test('실측표가 없는 옷과 옷장 옷은 비교하지 않는다', () => {
  assert.equal(sizeAdvice(item('top', null), 'M', {}), null);
  assert.equal(sizeAdvice({ ...knit, source: 'closet' }, 'M', {}), null);
});
