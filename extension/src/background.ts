// 백그라운드(service worker): 쇼핑몰 화면에서 받은 담기 요청을 우리 서버로 보낸다.
// 쇼핑몰 화면에서 직접 보내면 쇼핑몰 주소에서 보내는 요청이 되어 막히므로 여기서 보낸다.
// 보낼 곳은 우리 서버의 담기 API 하나로 고정한다 (화면이 다른 주소를 시킬 수 없게).
import { parseProductUrl } from '../../server/parser/url.ts';
import { SERVER_URL } from './config.ts';
import {
  IMPORT_MESSAGE,
  RECENT_KEY,
  RECENT_MAX,
  STATUS_TIMEOUT,
  STATUS_UNREACHABLE,
  type ImportMessage,
  type ImportResult,
  type RecentImport,
} from './messages.ts';

// 툴바의 입어봄 아이콘을 누르면 사이드 패널이 열리게 한다 (#10)
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

// 서버가 29CM 페이지를 읽는 데 최대 8초가 걸리므로 넉넉히 잡되, 끝없이 "담는 중…"에 머물지 않게 한다
const IMPORT_TIMEOUT_MS = 20_000;

async function sendImport(body: ImportMessage['body']): Promise<ImportResult> {
  try {
    const res = await fetch(`${SERVER_URL}/api/products/import`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      // 우리 사이트에 로그인한 쿠키를 같이 보내서 내 장바구니에 담기게 한다
      credentials: 'include',
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(IMPORT_TIMEOUT_MS),
    });
    return { status: res.status, data: await res.json().catch(() => null) };
  } catch (e) {
    // 시간 초과는 서버에 요청이 닿았을 수 있어서 "연결 못 함"과 나눈다
    const timedOut = e instanceof DOMException && e.name === 'TimeoutError';
    return { status: timedOut ? STATUS_TIMEOUT : STATUS_UNREACHABLE, data: null };
  }
}

// 담은 옷을 사이드 패널의 "최근 담은 옷"에 추가한다. 같은 상품·사이즈는 맨 위로 올린다
async function remember(result: ImportResult, sentSize: string) {
  const p = result.data?.product;
  if (!p) return;
  // 장바구니와 똑같이 보이도록 서버가 저장한 사이즈를 쓴다 (#62 리뷰)
  const size = result.data?.cartItem?.selected_size ?? sentSize.trim();
  const item: RecentImport = {
    productId: p.id,
    name: p.name,
    brand: p.brand,
    image: p.images[0] ?? null,
    size,
    url: p.url,
    pending: p.info_status === 'pending',
    at: Date.now(),
  };
  const saved = await chrome.storage.local.get(RECENT_KEY);
  const list = ((saved[RECENT_KEY] as RecentImport[] | undefined) ?? []).filter(
    (r) => !(r.productId === item.productId && r.size === item.size),
  );
  await chrome.storage.local.set({ [RECENT_KEY]: [item, ...list].slice(0, RECENT_MAX) });
}

chrome.runtime.onMessage.addListener((message: ImportMessage, sender, sendResponse) => {
  if (message?.type !== IMPORT_MESSAGE) return;

  // 무신사·29CM 상품 화면에서 온 요청만 받는다
  const from = sender.tab?.url ? parseProductUrl(new URL(sender.tab.url)) : null;
  if (!from) {
    sendResponse({ status: 400, data: { error: { code: 'NOT_PRODUCT_PAGE', message: '상품 페이지가 아니에요.' } } });
    return;
  }

  sendImport(message.body).then(async (result) => {
    sendResponse(result);
    // 사이드 패널은 저장된 목록이 바뀌면 알아서 다시 그린다
    if (result.status === 200 || result.status === 201) {
      await remember(result, message.body.selectedSize ?? '').catch(() => {});
    }
    // 로그아웃했으면 이전 계정이 담은 옷을 지운다. 같은 PC에서 계정을 바꿔 쓸 때 섞이지 않게 (#62 리뷰)
    if (result.status === 401) {
      await chrome.storage.local.remove(RECENT_KEY).catch(() => {});
    }
  });
  return true; // 응답을 나중에 보냄
});
