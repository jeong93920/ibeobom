// 사이드 패널: 쇼핑하면서 오른쪽에 입어봄 웹사이트를 띄운다 (#10).
// 로그인은 사이드 패널 안이 아니라 새 탭에서 한다 (구글 로그인은 다른 화면 안에 띄우면 막힘).
import { SERVER_URL } from './config.ts';
import { CART_UPDATED_MESSAGE } from './messages.ts';

const frame = document.getElementById('site') as HTMLIFrameElement;
const offline = document.getElementById('offline') as HTMLElement;

async function load() {
  // 서버가 꺼져 있으면 빈 화면 대신 안내를 보여준다
  try {
    await fetch(SERVER_URL, { method: 'HEAD', cache: 'no-store' });
    offline.hidden = true;
  } catch {
    offline.hidden = false;
  }
  frame.src = `${SERVER_URL}/?from=extension&t=${Date.now()}`;
}

document.getElementById('reload')!.addEventListener('click', load);
document.getElementById('open-tab')!.addEventListener('click', () => {
  chrome.tabs.create({ url: SERVER_URL });
});

// 담기에 성공하면 장바구니가 바뀌었으니 다시 불러온다
chrome.runtime.onMessage.addListener((message: { type?: string }) => {
  if (message?.type === CART_UPDATED_MESSAGE) load();
});

load();
