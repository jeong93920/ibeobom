import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SERVER_URL } from './config.ts';

test('서버 주소가 manifest 권한에 있어야 로그인 쿠키가 간다', () => {
  const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
  assert.ok(manifest.host_permissions.includes(`${new URL(SERVER_URL).origin}/*`));
});

test('서버 주소는 끝에 / 없이 쓴다', () => {
  assert.doesNotMatch(SERVER_URL, /\/$/);
  assert.doesNotThrow(() => new URL(SERVER_URL));
});
