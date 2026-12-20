import assert from 'node:assert/strict';
import { test } from 'node:test';
import { imageType } from './image-type.ts';

const bytes = (...parts: (number | string)[]) =>
  Uint8Array.from(parts.flatMap((p) => (typeof p === 'number' ? [p] : [...p].map((c) => c.charCodeAt(0)))));
const jpg = bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 'JFIF');

test('종류 표시가 잘못된 JPG도 사진으로 읽는다', () => {
  assert.equal(imageType(jpg, 'application/x-www-form-urlencoded'), 'image/jpeg');
  assert.equal(imageType(jpg, null), 'image/jpeg');
});

test('PNG와 WebP를 구분한다', () => {
  assert.equal(imageType(bytes(0x89, 'PNG', 13, 10, 26, 10), 'image/jpeg'), 'image/png');
  assert.equal(imageType(bytes('RIFF', 1, 2, 3, 4, 'WEBP'), null), 'image/webp');
});

test('모르는 파일은 이미지라고 표시된 것만 받는다', () => {
  assert.equal(imageType(bytes('GIF89a'), 'image/gif; charset=binary'), 'image/gif');
  assert.equal(imageType(bytes('<!doctype html>'), 'text/html; charset=utf-8'), null);
  assert.equal(imageType(bytes(), null), null);
});
