// 사이드 패널: 쇼핑하면서 내 장바구니를 보고, 비어 있는 정보를 채우러 가거나 피팅룸을 연다 (#10).
//
// 처음에는 사이드 패널 안에 웹사이트를 통째로 띄웠는데(iframe), 크롬이 확장 프로그램 안에 띄운 사이트에는
// 쿠키를 따로 나눠 줘서 로그인이 이어지지 않았다 (2026-12-13 실제 크롬에서 확인).
// 그래서 확장 프로그램이 장바구니 API(GET /api/cart)를 직접 불러서 그린다. 확장 프로그램 페이지에서 보내는
// 요청에는 웹사이트 로그인 쿠키가 같이 가서(host_permissions), 웹사이트와 같은 계정의 장바구니가 보인다.
// 웹사이트에서 고친 정보, 휴대폰(/add)에서 담은 옷도 같이 보인다.
import { SERVER_URL } from './config.ts';
import { RECENT_KEY } from './messages.ts';
import { fixUrl, toPanelItem, type ApiCartItem, type PanelItem } from './cart-view.ts';

const list = document.getElementById('list') as HTMLUListElement;
const notice = document.getElementById('notice') as HTMLElement;
const count = document.getElementById('count') as HTMLElement;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function openTab(url: string) {
  chrome.tabs.create({ url });
}

function render(items: PanelItem[]) {
  list.replaceChildren(
    ...items.map((r) => {
      const thumb = r.image ? el('img', { src: r.image, alt: '' }) : el('div', { className: 'noimg' });
      const meta = el('div', { className: 'meta', textContent: r.size ? `사이즈 ${r.size}` : '사이즈 미선택' });
      const info = el(
        'div',
        { className: 'info' },
        el('div', { className: 'brand', textContent: r.brand }),
        el('div', { className: 'name', textContent: r.name }),
        meta,
      );
      if (r.missing) {
        const fix = el('button', { type: 'button', className: 'fix', textContent: '정보 채우기' });
        fix.title = `비어 있는 정보: ${r.missing}`;
        fix.addEventListener('click', () => openTab(fixUrl(SERVER_URL, r.id)));
        info.append(fix);
      }
      return el('li', {}, el('a', { href: r.url, target: '_blank', rel: 'noopener', title: '쇼핑몰 상품 페이지 열기' }, thumb), info);
    }),
  );
}

function showNotice(text: string, action?: { label: string; onClick: () => void }) {
  notice.replaceChildren(text);
  if (action) {
    const b = el('button', { type: 'button', className: 'link', textContent: action.label });
    b.addEventListener('click', action.onClick);
    notice.append(' ', b);
  }
  notice.hidden = false;
}

let loading = false;

async function load() {
  if (loading) return;
  loading = true;
  try {
    const res = await fetch(`${SERVER_URL}/api/cart`, { credentials: 'include', cache: 'no-store' });
    if (res.status === 401) {
      list.replaceChildren();
      count.textContent = '';
      showNotice('입어봄에 로그인하면 내 장바구니가 여기 보여요.', { label: '로그인하기', onClick: () => openTab(SERVER_URL) });
      return;
    }
    if (!res.ok) throw new Error(String(res.status));
    const data = (await res.json()) as { items?: ApiCartItem[] };
    const items = (data.items ?? []).map(toPanelItem);
    render(items);
    count.textContent = items.length ? `${items.length}벌` : '';
    if (items.length) notice.hidden = true;
    else showNotice('무신사·29CM 상품 페이지 왼쪽 아래의 "피팅룸에 담기"를 눌러 보세요.');
  } catch {
    showNotice('장바구니를 불러오지 못했어요. 입어봄 서버가 켜져 있는지 확인해 주세요.', { label: '다시 시도', onClick: load });
  } finally {
    loading = false;
  }
}

document.getElementById('open')!.addEventListener('click', () => openTab(`${SERVER_URL}/cart`));
document.getElementById('refresh')!.addEventListener('click', load);

// 담기에 성공하면 백그라운드가 RECENT_KEY를 바꾸므로, 그걸 신호로 다시 불러온다
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[RECENT_KEY]) load();
});
// 웹사이트에서 정보를 채우고 돌아오면 다시 불러온다
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') load();
});
window.addEventListener('focus', load);

load();
