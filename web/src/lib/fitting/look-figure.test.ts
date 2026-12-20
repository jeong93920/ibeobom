import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STANDARD_SIZE } from '../fitting-render/measures.ts';
import type { LookItem } from '../looks/looks.ts';
import { layerKey, lookFigure } from './look-figure.ts';
import { fromCart, type RoomItem } from './room-items.ts';

// 실측이 없는 옷이라 그림은 늘 보통 치수 한 장이다
function item(id: string, category: string): RoomItem {
  return fromCart({
    id,
    selected_size: 'M',
    overrides: {},
    product: { name: id, brand: '', price: 10000, category, images: ['https://img/a.jpg'], size_table: null, info_status: 'ready' },
  });
}
const look = (...ids: string[]): LookItem[] => ids.map((item_id, layer) => ({ item_id, category: 'top', layer }));
const drawn = (...ids: string[]) => Object.fromEntries(ids.map((id) => [layerKey(id, STANDARD_SIZE), `${id}.png`]));

test('저장한 코디는 하의, 상의, 아우터 순서로 겹친다', () => {
  const items = [item('coat', 'outer'), item('knit', 'top'), item('jean', 'bottom')];
  const figure = lookFigure(look('coat', 'knit', 'jean'), items, drawn('coat', 'knit', 'jean'));
  assert.deepEqual(figure.urls, ['jean.png', 'knit.png', 'coat.png']);
  assert.equal(figure.waiting, 0);
});

test('입혀 본 적 없는 옷은 그리지 않고 센다', () => {
  const items = [item('knit', 'top'), item('jean', 'bottom')];
  const figure = lookFigure(look('knit', 'jean'), items, drawn('jean'));
  assert.deepEqual(figure.urls, ['jean.png']);
  assert.equal(figure.waiting, 1);
});

test('같은 종류는 한 벌만 입히고, 지운 옷과 가방은 뺀다', () => {
  const items = [item('knit', 'top'), item('tee', 'top'), item('bag', 'other')];
  const figure = lookFigure(look('knit', 'tee', 'bag', 'gone'), items, drawn('knit', 'tee', 'bag'));
  assert.deepEqual(figure.urls, ['knit.png']);
  assert.deepEqual(figure.ids, ['knit', 'tee', 'bag']);
  assert.equal(figure.waiting, 0);
});
