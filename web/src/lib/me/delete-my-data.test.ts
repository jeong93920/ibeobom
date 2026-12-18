import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deleteMyData, isBodyProfileDeleted, removeFolder, type PhotoFolder } from './delete-my-data.ts';

// 지운 순서를 기록하는 가짜 저장소. fail에 적은 것만 실패한다.
function fakeStore(fail: string[] = []) {
  const calls: string[] = [];
  return {
    calls,
    async deleteRows(table: string) {
      calls.push(table);
      if (fail.includes(table)) throw new Error(table);
    },
    async deleteBoughtClothes() {
      calls.push('bought');
      if (fail.includes('bought')) throw new Error('bought');
    },
    async removePhotos() {
      calls.push('photos');
      if (fail.includes('photos')) throw new Error('photos');
    },
  };
}

function fakeFolder(names: string[], pageSize = 2) {
  let files = names.map((name) => ({ name, isFolder: name.endsWith('/') }));
  const folder: PhotoFolder = {
    async list() {
      return files.slice(0, pageSize);
    },
    async remove(targets) {
      files = files.filter((f) => !targets.includes(f.name));
    },
  };
  return { folder, left: () => files.map((f) => f.name) };
}

test('체형, 기준 옷, 코디, 공유 링크, 옷장을 모두 지운다', async () => {
  const store = fakeStore();
  assert.deepEqual(await deleteMyData(store), { failed: [] });
  assert.deepEqual([...store.calls].sort(), [
    'body_profiles', 'bought', 'closet_items', 'looks', 'photos', 'reference_garments', 'shares',
  ]);
});

// 산 옷(cart_items 중 status = 'closet')은 deleteBoughtClothes로만 지운다.
// cart_items를 통째로 지우면 아직 안 산 장바구니 옷까지 사라진다.
test('장바구니 전체와 계정은 지우지 않는다', async () => {
  const store = fakeStore();
  await deleteMyData(store);
  assert.equal(store.calls.includes('cart_items'), false);
  assert.equal(store.calls.includes('users'), false);
});

test('사진을 먼저 지우고 옷장 기록을 지운다', async () => {
  const store = fakeStore();
  await deleteMyData(store);
  assert.ok(store.calls.indexOf('photos') < store.calls.indexOf('closet_items'));
});

test('사진을 못 지우면 옷장 기록은 남기고 나머지는 지운다', async () => {
  const store = fakeStore(['photos']);
  assert.deepEqual(await deleteMyData(store), { failed: ['내 옷 사진'] });
  assert.equal(store.calls.includes('closet_items'), false);
  assert.ok(store.calls.includes('body_profiles'));
  assert.ok(store.calls.includes('looks'));
});

test('하나가 실패해도 나머지를 지우고, 실패한 것을 알려 준다', async () => {
  const store = fakeStore(['looks']);
  assert.deepEqual(await deleteMyData(store), { failed: ['저장한 코디'] });
  assert.ok(store.calls.includes('closet_items'));
});

test('다른 정보만 실패하면 체형 정보는 지워진 것으로 본다', async () => {
  const { failed } = await deleteMyData(fakeStore(['photos']));
  assert.equal(isBodyProfileDeleted(failed), true);
});

test('체형 정보를 못 지웠거나 결과를 모르면 지워진 것으로 보지 않는다', async () => {
  const { failed } = await deleteMyData(fakeStore(['body_profiles']));
  assert.equal(isBodyProfileDeleted(failed), false);
  assert.equal(isBodyProfileDeleted(undefined), false);
});

test('사진이 한 번에 불러오는 개수보다 많아도 끝까지 지운다', async () => {
  const { folder, left } = fakeFolder(['1.png', '2.png', '3.png', '4.png', '5.png']);
  await removeFolder(folder);
  assert.deepEqual(left(), []);
});

test('사진이 없으면 그냥 끝난다', async () => {
  await removeFolder(fakeFolder([]).folder);
});

test('지웠는데도 사진이 그대로면 실패로 알린다', async () => {
  const stuck: PhotoFolder = {
    list: async () => [{ name: '1.png', isFolder: false }],
    remove: async () => {},
  };
  await assert.rejects(removeFolder(stuck));
});

test('하위 폴더가 있으면 다 지운 척하지 않고 실패로 알린다', async () => {
  await assert.rejects(removeFolder(fakeFolder(['old/']).folder));
});
