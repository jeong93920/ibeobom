import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autoSpots, boardHeight, boardSummary, fromLook, moveSpot, toLookItems } from './board.ts';
import { fromCart, type RoomItem } from './room-items.ts';

function item(id: string, category: string, rest: Partial<RoomItem> = {}): RoomItem {
  const base = fromCart({
    id,
    selected_size: 'M',
    overrides: {},
    product: {
      name: id,
      brand: '브랜드',
      price: 10000,
      category,
      images: ['https://img/a.jpg'],
      size_table: {
        unit: 'cm',
        rows: [
          { size: 'M', measurements: [{ name: '총장', value: 68 }] },
          { size: 'L', measurements: [{ name: '총장', value: 72 }] },
        ],
      },
      info_status: 'ready',
    },
  });
  return { ...base, ...rest };
}

test('큰 사이즈는 보드에서도 크게 보인다', () => {
  const top = item('a', 'top');
  assert.ok(boardHeight(top, 'L') > boardHeight(top, 'M'));
  assert.ok(boardHeight({ ...top, sizeTable: null }, 'M') > 0);
});

test('가방처럼 종류가 없는 상품은 옷보다 작게 놓는다', () => {
  const bag = item('bag', 'other');
  assert.equal(bag.category, null);
  assert.ok(boardHeight(bag, 'FREE') < boardHeight({ ...item('a', 'top'), sizeTable: null }, 'M'));
});

test('상의는 위, 하의는 아래에 겹치지 않는 자리로 놓는다', () => {
  const spots = autoSpots([item('a', 'top'), item('b', 'outer'), item('c', 'bottom')]);
  assert.ok(spots.a.y < spots.c.y);
  assert.equal(spots.a.y, spots.b.y);
  assert.ok(spots.a.x < spots.b.x);
  assert.deepEqual(autoSpots([item('a', 'top')]).a, { x: 50, y: 50 });
});

test('보드 밖으로 끌어도 잡을 수 있는 자리에 남는다', () => {
  assert.deepEqual(moveSpot({ x: 50, y: 50 }, 500, -500), { x: 92, y: 8 });
});

test('가진 옷은 새로 사는 금액에서 뺀다', () => {
  const summary = boardSummary([item('a', 'top'), item('b', 'bottom', { source: 'closet', price: null })]);
  assert.deepEqual(summary, { buying: 1, owned: 1, total: 10000 });
});

test('저장한 코디를 같은 순서와 사이즈로 다시 펼치고, 없어진 옷은 센다', () => {
  const items = [item('a', 'top'), item('b', 'bottom')];
  const look = toLookItems([items[1], items[0]], () => 'L');
  assert.deepEqual(fromLook(look, items), { ids: ['b', 'a'], sizes: { a: 'L', b: 'L' }, missing: 0 });
  assert.equal(fromLook(look, [items[0]]).missing, 1);
});
