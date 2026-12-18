import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ClosetError, isOwnPhoto, isPng, parseClothes, photoPath } from './closet.ts';

const USER = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

test('종류만 있어도 등록할 수 있다 (실측은 선택)', () => {
  assert.deepEqual(parseClothes('top', null), { category: 'top', measurements: null });
  assert.deepEqual(parseClothes('outer', '{}'), { category: 'outer', measurements: null });
});

test('실측은 소수 첫째 자리까지 저장한다', () => {
  assert.deepEqual(parseClothes('bottom', '{"length":102.34,"waist":38}'), {
    category: 'bottom',
    measurements: { length: 102.3, waist: 38 },
  });
});

test('모르는 종류는 받지 않는다', () => {
  for (const category of ['other', '', null, 'toString']) {
    assert.throws(() => parseClothes(category, null), ClosetError);
  }
});

test('종류에 맞지 않는 실측 항목은 받지 않는다', () => {
  assert.throws(() => parseClothes('top', '{"waist":38}'), ClosetError);
  assert.throws(() => parseClothes('top', '{"constructor":38}'), ClosetError);
});

test('이상한 실측 값은 받지 않는다', () => {
  for (const raw of ['{"length":0}', '{"length":-1}', '{"length":301}', '{"length":"70"}', '{"length":0.01}', '[]', 'null', '글자']) {
    assert.throws(() => parseClothes('top', raw), ClosetError, raw);
  }
});

test('파일 앞부분으로 PNG인지 확인한다', () => {
  assert.equal(isPng(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])), true);
  assert.equal(isPng(new TextEncoder().encode('<svg onload=1>')), false);
  assert.equal(isPng(new Uint8Array([0x89, 0x50])), false);
});

test('자기 폴더에 있는 사진만 내 사진으로 본다', () => {
  assert.equal(isOwnPhoto(USER, photoPath(USER, 'abc')), true);
  assert.equal(isOwnPhoto(USER, photoPath(OTHER, 'abc')), false);
  assert.equal(isOwnPhoto(USER, `${USER}/../${OTHER}/abc.png`), false);
  assert.equal(isOwnPhoto(USER, `${USER}/`), false);
  assert.equal(isOwnPhoto(USER, 'https://example.com/a.png'), false);
});
