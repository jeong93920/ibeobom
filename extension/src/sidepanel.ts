// 사이드 패널: 쇼핑하면서 방금 담은 옷을 보고, 피팅룸을 연다 (#10).
//
// 처음에는 사이드 패널 안에 웹사이트를 통째로 띄웠는데(iframe), 크롬이 확장 프로그램 안에 띄운 사이트에는
// 쿠키를 따로 나눠 줘서 로그인이 이어지지 않았다 (2026-12-13 실제 크롬에서 확인).
// 그래서 담기 결과를 저장해 두고 확장 프로그램이 직접 그린다. 피팅룸은 로그인이 이어지는 새 탭에서 연다.
import { SERVER_URL } from './config.ts';
import { RECENT_KEY, type RecentImport } from './messages.ts';

const list = document.getElementById('list') as HTMLUListElement;
const empty = document.getElementById('empty') as HTMLElement;
const clear = document.getElementById('clear') as HTMLButtonElement;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function timeAgo(at: number): string {
  const min = Math.floor((Date.now() - at) / 60000);
  if (min < 1) return '방금';
  if (min < 60) return `${min}분 전`;
  const hour = Math.floor(min / 60);
  return hour < 24 ? `${hour}시간 전` : `${Math.floor(hour / 24)}일 전`;
}

function render(items: RecentImport[]) {
  list.replaceChildren(
    ...items.map((r) => {
      const thumb = r.image ? el('img', { src: r.image, alt: '' }) : el('div', { className: 'noimg' });
      const meta = el('div', { className: 'meta' }, [r.size && `사이즈 ${r.size}`, timeAgo(r.at)].filter(Boolean).join(' · '));
      if (r.pending) meta.append(' · ', el('span', { className: 'pending', textContent: '정보 대기 중' }));
      return el(
        'li',
        {},
        el('a', { href: r.url, target: '_blank', rel: 'noopener', title: '쇼핑몰 상품 페이지 열기' }, thumb),
        el('div', { className: 'info' }, el('div', { className: 'brand', textContent: r.brand }), el('div', { className: 'name', textContent: r.name }), meta),
      );
    }),
  );
  empty.hidden = items.length > 0;
  clear.hidden = items.length === 0;
}

async function load() {
  const saved = await chrome.storage.local.get(RECENT_KEY);
  render((saved[RECENT_KEY] as RecentImport[] | undefined) ?? []);
}

document.getElementById('open')!.addEventListener('click', () => {
  chrome.tabs.create({ url: SERVER_URL });
});

// 이 PC의 목록만 지운다. 장바구니(서버)에 담긴 옷은 그대로다
clear.addEventListener('click', () => {
  chrome.storage.local.remove(RECENT_KEY);
});

// 담기에 성공하면 백그라운드가 목록을 저장하고, 여기서는 바뀐 것을 보고 다시 그린다
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[RECENT_KEY]) load();
});

load();
