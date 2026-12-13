// 백그라운드(service worker): 쇼핑몰 화면에서 받은 담기 요청을 우리 서버로 보낸다.
// 쇼핑몰 화면에서 직접 보내면 쇼핑몰 주소에서 보내는 요청이 되어 막히므로 여기서 보낸다.
// 보낼 곳은 우리 서버의 담기 API 하나로 고정한다 (화면이 다른 주소를 시킬 수 없게).
import { parseProductUrl } from '../../server/parser/url.ts';
import { SERVER_URL } from './config.ts';
import { CART_UPDATED_MESSAGE, IMPORT_MESSAGE, type ImportMessage, type ImportResult } from './messages.ts';

// 툴바의 입어봄 아이콘을 누르면 사이드 패널이 열리게 한다 (#10)
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

async function sendImport(body: ImportMessage['body']): Promise<ImportResult> {
  try {
    const res = await fetch(`${SERVER_URL}/api/products/import`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      // 우리 사이트에 로그인한 쿠키를 같이 보내서 내 장바구니에 담기게 한다
      credentials: 'include',
      body: JSON.stringify(body),
    });
    return { status: res.status, data: await res.json().catch(() => null) };
  } catch {
    return { status: 0, data: null };
  }
}

chrome.runtime.onMessage.addListener((message: ImportMessage, sender, sendResponse) => {
  if (message?.type !== IMPORT_MESSAGE) return;

  // 무신사·29CM 상품 화면에서 온 요청만 받는다
  const from = sender.tab?.url ? parseProductUrl(new URL(sender.tab.url)) : null;
  if (!from) {
    sendResponse({ status: 400, data: { error: { code: 'NOT_PRODUCT_PAGE', message: '상품 페이지가 아니에요.' } } });
    return;
  }

  sendImport(message.body).then((result) => {
    sendResponse(result);
    // 사이드 패널이 열려 있으면 새로고침하게 알린다. 닫혀 있으면 받는 곳이 없어서 오류가 나는데 무시한다
    if (result.status === 200 || result.status === 201) {
      chrome.runtime.sendMessage({ type: CART_UPDATED_MESSAGE }).catch(() => {});
    }
  });
  return true; // 응답을 나중에 보냄
});
