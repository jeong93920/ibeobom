// npm run login: 브라우저로 Google 로그인을 하고 로그인 정보를 저장한다.
// Supabase에 이미 등록된 http://localhost:3000/auth/callback을 쓴다. 그래서 3000번 포트가 비어 있어야 한다.
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { SESSION_FILE } from './config.ts';
import { createDb } from './session.ts';

const PORT = 3000;
const CALLBACK = `http://localhost:${PORT}/auth/callback`;
const WAIT_MS = 5 * 60 * 1000;

const db = createDb();

const http = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', CALLBACK);
  const reply = (status: number, text: string) => {
    res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' });
    res.end(`<!doctype html><meta charset="utf-8"><title>입어봄</title><p>${text}</p>`);
  };
  const code = url.searchParams.get('code');
  if (url.pathname !== '/auth/callback' || !code) return reply(404, '로그인 주소가 아니에요.');

  const { error } = await db.auth.exchangeCodeForSession(code);
  if (error) {
    reply(400, '로그인하지 못했어요. 터미널에서 다시 실행해 주세요.');
    return finish(1, `로그인하지 못했어요: ${error.message}`);
  }
  reply(200, '로그인했어요. 이 창을 닫아도 돼요.');
  finish(0, `로그인했어요. 로그인 정보: ${SESSION_FILE}`);
});

function finish(code: number, message: string) {
  console.log(message);
  process.exitCode = code;
  clearTimeout(timer);
  http.close();
}

const timer = setTimeout(() => finish(1, '5분 동안 로그인하지 않아서 멈췄어요.'), WAIT_MS);

const BUSY =
  '3000번 포트를 다른 프로그램(웹사이트 개발 서버 등)이 쓰고 있어요. 잠깐 끄고 다시 실행해 주세요.';

// 맥에서는 다른 서버가 모든 주소(*)로 3000번을 쓰고 있어도 listen이 성공해서, 먼저 연결해 본다
function portInUse(): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ port: PORT, host: 'localhost' });
    const done = (used: boolean) => {
      socket.destroy();
      resolve(used);
    };
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

http.on('error', (e: NodeJS.ErrnoException) => {
  finish(1, e.code === 'EADDRINUSE' ? BUSY : `로그인 창을 준비하지 못했어요: ${e.message}`);
});

if (await portInUse()) {
  finish(1, BUSY);
} else {
  http.listen(PORT, 'localhost', openLogin);
}

async function openLogin() {
  const { data, error } = await db.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: CALLBACK,
      skipBrowserRedirect: true,
      // 옷을 담은 계정과 다른 계정으로 바로 넘어가지 않게 항상 고르게 한다
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error || !data.url) return finish(1, `로그인 주소를 만들지 못했어요: ${error?.message}`);
  console.log(`아래 주소를 브라우저에서 열고 로그인해 주세요.\n\n${data.url}\n`);
}
