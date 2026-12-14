// 피팅룸 데모 서버. 빌드 도구 없이 src/*.ts를 그대로 브라우저에 보낸다.
//   cd fitting && npm run demo   →   http://localhost:5174
//
// /lib/xxx.js 요청이 오면 src/xxx.ts의 타입만 지우고(Node 내장 기능) import 경로의 .ts를 .js로 바꿔서 보낸다.
// 그래서 데모 화면은 서비스에서 쓸 코드와 같은 코드로 돌아간다.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.env.PORT) || 5174;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
};

// 데모 폴더 밖 파일은 보내지 않는다
function safePath(base, urlPath) {
  const p = normalize(join(base, urlPath));
  return p.startsWith(base) ? p : null;
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  let path = decodeURIComponent(url.pathname);

  if (path.startsWith('/lib/') && path.endsWith('.js')) {
    const file = safePath(join(root, 'src'), path.slice('/lib'.length).replace(/\.js$/, '.ts'));
    if (!file || file.endsWith('.test.ts')) return notFound(res);
    const ts = await readFile(file, 'utf8');
    const js = stripTypeScriptTypes(ts).replace(/(from\s+['"]\.\/[^'"]+)\.ts(['"])/g, '$1.js$2');
    res.writeHead(200, { 'content-type': TYPES['.js'], 'cache-control': 'no-store' });
    return res.end(js);
  }

  if (path === '/') path = '/index.html';
  const file = safePath(join(root, 'demo'), path);
  if (!file) return notFound(res);
  const body = await readFile(file);
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(body);
}

function notFound(res) {
  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('없는 파일입니다');
}

createServer((req, res) => {
  handle(req, res).catch((e) => (e.code === 'ENOENT' ? notFound(res) : (res.writeHead(500), res.end(String(e)))));
}).listen(port, '127.0.0.1', () => {
  console.log(`피팅룸 데모: http://localhost:${port}`);
});
