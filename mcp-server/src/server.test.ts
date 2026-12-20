import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { fromCartRow, fromUploadedRow, type CartRow, type Measurements } from './garments.ts';
import { createServer } from './server.ts';
import { UserError, type Store } from './store.ts';

const size = (name: string, length: number, chest: number) => ({
  size: name,
  measurements: [
    { name: '총장', value: length },
    { name: '가슴단면', value: chest },
  ],
});

function row(id: string, over: Partial<NonNullable<CartRow['product']>> = {}): CartRow {
  return {
    id,
    selected_size: 'M',
    overrides: {},
    product: {
      shop: 'musinsa',
      url: 'https://www.musinsa.com/products/1',
      name: `니트 ${id}`,
      brand: '브랜드',
      price: 30000,
      category: 'top',
      images: ['https://img/a.jpg'],
      size_table: { unit: 'cm', rows: [size('M', 66, 52), size('L', 69, 55)] },
      info_status: 'ready',
      ...over,
    },
  };
}

const saved: unknown[] = [];

async function connect(over: Partial<Store> = {}) {
  const store: Store = {
    cart: async () =>
      [row('knit'), row('pants', { category: 'bottom', size_table: null })].flatMap(
        (r) => fromCartRow(r, 'cart') ?? [],
      ),
    closet: async () => [
      fromCartRow(row('old', { name: '아끼는 니트' }), 'closet')!,
      fromUploadedRow({
        id: 'photo',
        category: 'bottom',
        measurements: { length: 100, waist: 38 },
      }),
    ],
    reference: async (): Promise<Measurements | null> => ({ length: 69, chest: 55 }),
    saveLook: async (name, items) => void saved.push({ name, items }),
    ...over,
  };
  const client = new Client({ name: 'test', version: '1.0.0' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([createServer(store, 'https://site').connect(a), client.connect(b)]);
  return async (name: string, args: Record<string, unknown> = {}) => {
    const result = await client.callTool({ name, arguments: args });
    const [{ text }] = result.content as [{ text: string }];
    return {
      failed: result.isError === true,
      text,
      data: result.isError ? null : JSON.parse(text),
    };
  };
}

test('SPEC에 적은 도구 네 개가 보인다', async () => {
  const client = new Client({ name: 'test', version: '1.0.0' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([createServer({} as Store, 'https://site').connect(a), client.connect(b)]);
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), [
    'compare_size',
    'list_cart',
    'list_closet',
    'make_outfit',
  ]);
});

test('장바구니는 고른 사이즈의 실측과 총액을 준다', async () => {
  const { data } = await (await connect())('list_cart');
  assert.equal(data.total_price, 60000);
  assert.deepEqual(data.items[0].measurements_cm, { length: 66, chest: 52 });
});

test('사용자가 고친 이름과 종류를 쓴다', () => {
  const item = fromCartRow(
    { ...row('x', { category: 'other' }), overrides: { name: '고친 이름', category: 'top' } },
    'cart',
  );
  assert.equal(item?.name, '고친 이름');
  assert.equal(item?.category, 'top');
});

test('코디를 저장하고 새로 살 옷 금액만 더한다', async () => {
  const { data } = await (
    await connect()
  )('make_outfit', {
    name: '출근룩',
    item_ids: ['knit', 'photo', 'knit'],
  });
  assert.equal(data.price_to_buy, 30000);
  assert.equal(data.open_url, 'https://site/fitting-room?items=knit,photo');
  assert.deepEqual(saved, [
    {
      name: '출근룩',
      items: [
        { item_id: 'knit', category: 'top', layer: 0, source: 'cart', selected_size: 'M' },
        { item_id: 'photo', category: 'bottom', layer: 1, source: 'closet' },
      ],
    },
  ]);
});

test('코디를 내 마네킹에 입혀 볼 링크도 준다', async () => {
  const call = await connect();
  const { data } = await call('make_outfit', { name: '출근룩', item_ids: ['knit', 'old'] });
  assert.equal(data.try_on_url, 'https://site/ai-fitting?items=knit,old');
  assert.equal('try_on_note' in data, false);
  assert.equal('not_in_try_on' in data, false);
  const mine = await call('make_outfit', { name: '출근룩', item_ids: ['knit', 'photo'] });
  assert.match(mine.data.try_on_note, /동의해야/);
});

test('종류를 모르는 옷은 입혀 볼 링크에서 뺀다', async () => {
  const call = await connect({
    cart: async () =>
      [row('knit'), row('bag', { category: 'other' })].flatMap((r) => fromCartRow(r, 'cart') ?? []),
  });
  const { data } = await call('make_outfit', { name: '출근룩', item_ids: ['bag', 'knit'] });
  assert.equal(data.open_url, 'https://site/fitting-room?items=bag,knit');
  assert.equal(data.try_on_url, 'https://site/ai-fitting?items=knit');
  assert.deepEqual(data.not_in_try_on, ['니트 bag']);
  const bag = await call('make_outfit', { name: '가방', item_ids: ['bag'] });
  assert.equal('try_on_url' in bag.data, false);
});

test('내 것이 아닌 옷이 섞이면 저장하지 않는다', async () => {
  const before = saved.length;
  const { failed, text } = await (
    await connect()
  )('make_outfit', {
    name: '출근룩',
    item_ids: ['knit', 'someone-else'],
  });
  assert.equal(failed, true);
  assert.match(text, /없는 옷/);
  assert.equal(saved.length, before);
});

test('기준 옷과 가장 가까운 사이즈를 알려 준다', async () => {
  const { data } = await (await connect())('compare_size', { item_id: 'knit' });
  assert.deepEqual(data.recommended_sizes, ['L']);
  assert.deepEqual(data.sizes[0].difference_cm, { 총장: -3, 가슴단면: -3 });
});

test('기준 옷이 없으면 옷장 옷과 비교할 수 있다', async () => {
  const call = await connect({ reference: async () => null });
  const none = await call('compare_size', { item_id: 'knit' });
  assert.match(none.text, /closet_item_id/);
  const { data } = await call('compare_size', { item_id: 'knit', closet_item_id: 'old' });
  assert.deepEqual(data.recommended_sizes, ['M']);
  assert.equal(data.compared_with, '아끼는 니트 (M)');
});

test('비교할 수 없는 옷은 이유를 알려 준다', async () => {
  const call = await connect();
  assert.match((await call('compare_size', { item_id: 'pants' })).text, /실측표가 없어서/);
  assert.match(
    (await call('compare_size', { item_id: 'knit', closet_item_id: 'photo' })).text,
    /상의는 상의끼리/,
  );
});

test('예상 못 한 오류의 내용은 AI에게 보내지 않는다', async (t) => {
  t.mock.method(console, 'error', () => {});
  const call = await connect({
    cart: async () => {
      throw new Error('secret detail');
    },
    closet: async () => {
      throw new UserError('로그인해 주세요.');
    },
  });
  assert.equal((await call('list_cart')).text, '요청을 처리하지 못했어요.');
  assert.equal((await call('list_closet')).text, '로그인해 주세요.');
});
