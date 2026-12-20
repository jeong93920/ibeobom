// 백그라운드(service worker): 쇼핑몰 화면에서 받은 담기 요청을 우리 서버로 보낸다.
// 쇼핑몰 화면에서 직접 보내면 쇼핑몰 주소에서 보내는 요청이 되어 막히므로 여기서 보낸다.
// 보낼 곳은 우리 서버의 담기 API 하나로 고정한다 (화면이 다른 주소를 시킬 수 없게).
import { parseProductUrl } from '../../server/parser/url.ts';
import { SERVER_URL } from './config.ts';
import { cartProductUrl, optionCandidates, outcomeOf, pickColor, pickSize, uniqueRows, type BulkOutcome, type CartRow } from './shops/cart.ts';
import { isCm29CartPage } from './shops/cm29-cart.ts';
import { isMusinsaCartPage } from './shops/musinsa-cart.ts';
import {
  BULK_PORT,
  IMPORT_MESSAGE,
  READ_MESSAGE,
  RECENT_KEY,
  RECENT_MAX,
  STATUS_TIMEOUT,
  STATUS_UNREACHABLE,
  type BulkDone,
  type BulkProgress,
  type BulkStart,
  type ImportMessage,
  type ImportResult,
  type ReadMessage,
  type ReadResult,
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

// ── 장바구니 일괄 가져오기 (#25) ──
// 장바구니 화면에서 받은 목록의 상품 페이지를 뒤쪽 탭으로 하나씩 열어, 그 화면의 담기 코드로 읽고 담은 뒤 닫는다.
// 실측표는 화면이 그려져야 생겨서 상품 HTML만 받아서는 읽을 수 없다 (docs/design/25-cart-bulk-import.md).

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const TAB_LOAD_TIMEOUT_MS = 20_000;
const READ_TIMEOUT_MS = 25_000;

async function waitTabComplete(tabId: number): Promise<void> {
  const deadline = Date.now() + TAB_LOAD_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (!tab) throw new Error('탭이 닫혔어요.');
    if (tab.status === 'complete') return;
    await wait(300);
  }
}

// 상품 화면의 content script가 준비될 때까지 몇 번 물어본다
async function readInTab(tabId: number): Promise<ReadResult> {
  const deadline = Date.now() + READ_TIMEOUT_MS;
  while (Date.now() < deadline) {
    try {
      const r = await chrome.tabs.sendMessage<ReadMessage, ReadResult>(tabId, { type: READ_MESSAGE });
      if (r) return r;
    } catch {
      // 아직 content script가 없음
    }
    await wait(500);
  }
  return { ok: false, readError: '상품 화면을 읽는 데 시간이 너무 오래 걸렸어요.' };
}

async function importCartRow(row: CartRow): Promise<{ outcome: BulkOutcome; name: string }> {
  const url = cartProductUrl(row);
  const tab = await chrome.tabs.create({ url, active: false });
  const tabId = tab.id;
  if (tabId === undefined) return { outcome: 'failed', name: row.productId };
  try {
    await waitTabComplete(tabId);
    const read = await readInTab(tabId);
    // 화면을 못 읽으면 링크만 보내 "정보 대기 중"으로 담고, 못 읽은 이유는 실패 기록(#27)에 남긴다
    const body: ImportMessage['body'] = read.ok
      ? {
          url,
          page: read.page,
          selectedSize: pickSize(optionCandidates(row.optionText), read.page.options),
          selectedColor: pickColor(row.optionText, read.page.colors ?? []),
        }
      : { url, readError: read.readError };
    const result = await sendImport(body);
    if (result.status === 200 || result.status === 201) {
      await remember(result, body.selectedSize ?? '').catch(() => {});
    }
    if (result.status === 401) await chrome.storage.local.remove(RECENT_KEY).catch(() => {});
    const product = result.data?.product;
    return {
      outcome: outcomeOf(result.status, product?.info_status === 'pending'),
      name: product?.name ?? (read.ok ? read.page.name : row.productId),
    };
  } catch {
    return { outcome: 'failed', name: row.productId };
  } finally {
    await chrome.tabs.remove(tabId).catch(() => {});
  }
}

// 화면이 보낸 목록은 믿지 않고 모양을 다시 맞춘다 (그 쇼핑몰의 상품만, 최대 개수까지)
function cleanRows(raw: unknown, shop: CartRow['shop']): CartRow[] {
  if (!Array.isArray(raw)) return [];
  const rows = raw
    .filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
    .map((r) => ({
      shop,
      productId: String(r.productId ?? ''),
      optionText: String(r.optionText ?? '').slice(0, 200),
      key: String(r.key ?? '').slice(0, 200),
    }))
    .filter((r) => r.shop === shop);
  return uniqueRows(rows);
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== BULK_PORT) return;

  // 무신사·29CM 장바구니 화면에서 연 연결만 받는다
  const from = port.sender?.tab?.url ? new URL(port.sender.tab.url) : null;
  const shop = from && isMusinsaCartPage(from) ? 'musinsa' : from && isCm29CartPage(from) ? '29cm' : null;
  if (!shop) {
    port.disconnect();
    return;
  }

  // 장바구니 탭을 닫거나 새로고침하면 남은 옷은 담지 않는다
  let stopped = false;
  let running = false;
  port.onDisconnect.addListener(() => (stopped = true));
  const post = (m: BulkProgress | BulkDone) => {
    if (!stopped) port.postMessage(m);
  };

  port.onMessage.addListener(async (message: BulkStart) => {
    if (message?.type !== 'start' || running) return;
    running = true;
    const rows = cleanRows(message.rows, shop);
    const outcomes: BulkOutcome[] = [];
    for (const [i, row] of rows.entries()) {
      if (stopped) break;
      const { outcome, name } = await importCartRow(row);
      outcomes.push(outcome);
      post({ type: 'progress', done: i + 1, total: rows.length, outcome, name });
      if (outcome === 'login') break; // 로그인이 풀렸으면 나머지도 다 실패하니 멈춘다
    }
    post({ type: 'done', outcomes });
  });
});
