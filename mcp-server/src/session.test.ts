import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileStorage } from './session.ts';

test('로그인 정보는 본인만 읽을 수 있는 파일에 저장한다', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ibeobom-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const file = join(dir, 'sub', 'session.json');
  const storage = fileStorage(file);
  assert.equal(storage.getItem('a'), null);
  storage.setItem('a', '1');
  storage.setItem('b', '2');
  storage.removeItem('a');
  assert.equal(storage.getItem('a'), null);
  assert.equal(storage.getItem('b'), '2');
  assert.equal(statSync(file).mode & 0o777, 0o600);
});

test('파일이 깨져 있으면 로그인하지 않은 것으로 본다', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ibeobom-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const file = join(dir, 'session.json');
  writeFileSync(file, '{깨짐');
  assert.equal(fileStorage(file).getItem('a'), null);
});
