import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autoSpots, boardHeight, boardSummary, fromLook, moveSpot, resizeSpot, toLookItems } from './board.ts';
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

test('가방은 옷보다 작게, 모자·신발은 가방보다 작게 놓는다', () => {
  const bag = item('스몰 숄더백_A1', 'other');
  const shoes = item('스니커즈', 'other');
  assert.equal(bag.category, null);
  assert.ok(boardHeight(shoes, '250') < boardHeight(bag, 'FREE'));
  // 옆으로 긴 사진은 가로가 긴 쪽이라 높이가 더 작다
  assert.equal(boardHeight(shoes, '250', 2), boardHeight(shoes, '250') / 2);
  assert.ok(boardHeight(bag, 'FREE') < boardHeight({ ...item('a', 'top'), sizeTable: null }, 'M'));
});

test('상의는 위, 하의는 아래에 겹치지 않는 자리로 놓는다', () => {
  const spots = autoSpots([item('a', 'top'), item('b', 'outer'), item('c', 'bottom')]);
  assert.ok(spots.a.y < spots.c.y);
  assert.equal(spots.a.y, spots.b.y);
  assert.ok(spots.a.x < spots.b.x);
  assert.deepEqual(autoSpots([item('a', 'top')]).a, { x: 50, y: 50 });
});

test('상의가 여러 벌이어도 양 끝 옷이 보드 안에 들어온다', () => {
  for (const count of [3, 5]) {
    const tops = Array.from({ length: count }, (_, i) => item(`t${i}`, 'top'));
    const xs = Object.values(autoSpots(tops)).map((s) => s.x);
    assert.deepEqual([xs[0], xs[count - 1]], [24, 76]);
    assert.ok(xs.every((x, i) => i === 0 || x > xs[i - 1]));
  }
  assert.deepEqual(Object.values(autoSpots([item('a', 'top'), item('b', 'top')])).map((s) => s.x), [25, 75]);
});

test('긴 코트도 위가 잘리지 않게 놓는다', () => {
  const coat = item('b', 'outer', {
    sizeTable: { sizes: { FREE: { length: 128 } } } as unknown as RoomItem['sizeTable'],
  });
  const spots = autoSpots([item('a', 'top'), coat, item('c', 'bottom')]);
  const half = boardHeight(coat, 'FREE') / 2;
  assert.ok(spots.b.y - half >= 0 && spots.b.y + half <= 100);
  assert.equal(spots.a.y, 25);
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

test('옷 크기를 바꾸고, 옮겨도 바꾼 크기가 남는다', () => {
  const spot = { x: 50, y: 50 };
  assert.deepEqual(resizeSpot(spot, 0.5), { x: 50, y: 50, scale: 0.5 });
  assert.equal(moveSpot(resizeSpot(spot, 0.5), 10, 0).scale, 0.5);
  assert.equal(resizeSpot(spot, 0.01).scale, 0.4);
  assert.equal(resizeSpot(spot, 100).scale, 1.6);
  assert.equal(resizeSpot(spot, NaN), spot);
});
