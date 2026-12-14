// 무신사·29CM 화면에 "피팅룸에 담기" 버튼을 붙인다.
// 쇼핑몰의 원래 장바구니 버튼이나 화면은 건드리지 않고, 화면 왼쪽 아래(상품 사진 쪽)에 따로 띄운다.
// 오른쪽 아래는 무신사 사이즈 선택 칸을 가려서 왼쪽으로 옮겼다.
import type { PagePayload } from '../../server/parser/types.ts';
import { parseProductUrl } from '../../server/parser/url.ts';
import { SERVER_URL } from './config.ts';
import {
  IMPORT_MESSAGE,
  STATUS_DISCONNECTED,
  STATUS_TIMEOUT,
  STATUS_UNREACHABLE,
  type ImportMessage,
  type ImportResult,
} from './messages.ts';
import { read29cm } from './shops/cm29.ts';
import { readMusinsa, readMusinsaSelectedSize } from './shops/musinsa.ts';

const STYLE = `
  :host { all: initial; }
  .wrap { position: fixed; left: 80px; bottom: 24px; z-index: 2147483647;
    font: 14px/1.4 -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', sans-serif; color: #111; }
  button { font: inherit; cursor: pointer; border: 0; }
  .main { background: #111; color: #fff; padding: 12px 18px; border-radius: 999px;
    box-shadow: 0 4px 16px rgba(0,0,0,.2); font-weight: 600; }
  .panel { position: absolute; left: 0; bottom: 56px; width: 260px; background: #fff;
    border-radius: 12px; padding: 16px; box-shadow: 0 8px 28px rgba(0,0,0,.18); }
  .title { font-weight: 700; margin-bottom: 8px; }
  .sizes { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0 12px; }
  .size { border: 1px solid #ddd; background: #fff; padding: 6px 10px; border-radius: 8px; }
  .size[aria-pressed="true"] { border-color: #111; background: #111; color: #fff; }
  .row { display: flex; gap: 8px; }
  .ok { flex: 1; background: #111; color: #fff; padding: 10px; border-radius: 8px; font-weight: 600; }
  .ok:disabled { background: #bbb; cursor: default; }
  .sub { flex: 1; background: #f2f2f2; padding: 10px; border-radius: 8px; }
  .msg { margin: 4px 0 12px; color: #444; }
  .msg.err { color: #c0392b; }
  a { color: #111; font-weight: 600; }
  .close { position: absolute; top: 8px; right: 10px; background: none; font-size: 18px; color: #888; }
`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function currentProduct() {
  return parseProductUrl(new URL(location.href));
}

function readPage(): { page: PagePayload; preselected: string } {
  const ref = currentProduct();
  if (!ref) throw new Error('상품 페이지가 아니에요.');
  if (ref.shop === 'musinsa') {
    const page = readMusinsa(document, ref.productId);
    return { page, preselected: readMusinsaSelectedSize(document, page.options) };
  }
  return { page: read29cm(document, ref.productId), preselected: '' };
}

// 백그라운드가 오류로 멈춰 대답이 없을 때도 버튼이 "담는 중…"에 머물지 않게 한다 (서버 요청 제한 20초보다 길게)
const SEND_TIMEOUT_MS = 25_000;

async function send(body: ImportMessage['body']): Promise<ImportResult> {
  try {
    const timeout = new Promise<ImportResult>((resolve) =>
      setTimeout(() => resolve({ status: STATUS_TIMEOUT, data: null }), SEND_TIMEOUT_MS),
    );
    return await Promise.race([
      chrome.runtime.sendMessage<ImportMessage, ImportResult>({ type: IMPORT_MESSAGE, body }),
      timeout,
    ]);
  } catch {
    // 확장 프로그램을 새로 고친 뒤 열려 있던 탭에서 누르면 연결이 끊겨 있다
    return { status: STATUS_DISCONNECTED, data: null };
  }
}

function resultMessage(r: ImportResult): { text: string; error: boolean; link?: string } {
  if (r.status === 200 || r.status === 201) {
    return { text: r.status === 200 ? '이미 피팅룸 장바구니에 있어요.' : '피팅룸 장바구니에 담았어요!', error: false, link: '피팅룸 열기' };
  }
  if (r.status === 401) return { text: '입어봄에 로그인한 뒤 다시 눌러주세요.', error: true, link: '입어봄 로그인하기' };
  if (r.status === STATUS_UNREACHABLE) return { text: '입어봄 서버에 연결하지 못했어요.', error: true };
  if (r.status === STATUS_TIMEOUT) {
    // 서버에서는 담겼을 수도 있으니 "실패"라고 하지 않고 확인을 부탁한다
    return { text: '응답이 늦어요. 이미 담겼을 수 있으니 피팅룸 장바구니를 확인해 주세요.', error: true, link: '피팅룸 열기' };
  }
  if (r.status === STATUS_DISCONNECTED) return { text: '확장 프로그램이 업데이트됐어요. 페이지를 새로고침해 주세요.', error: true };
  return { text: r.data?.error?.message ?? '담지 못했어요. 잠시 후 다시 시도해 주세요.', error: true };
}

function mount() {
  const host = document.createElement('div');
  host.id = 'ibeobom-root';
  // 쇼핑몰 화면의 스타일과 섞이지 않게 shadow DOM 안에 그린다
  const root = host.attachShadow({ mode: 'closed' });
  root.append(el('style', { textContent: STYLE }));
  const wrap = el('div', { className: 'wrap' });
  const panel = el('div', { className: 'panel', hidden: true });
  const main = el('button', { className: 'main', textContent: '피팅룸에 담기' });
  wrap.append(panel, main);
  root.append(wrap);
  document.documentElement.append(host);

  const show = (...children: (Node | string)[]) => {
    panel.replaceChildren(
      el('button', { className: 'close', textContent: '×', title: '닫기', onclick: () => (panel.hidden = true) }),
      ...children,
    );
    panel.hidden = false;
  };

  const submit = async (body: ImportMessage['body']) => {
    show(el('div', { className: 'msg', textContent: '담는 중…' }));
    const r = resultMessage(await send(body));
    show(
      el('div', { className: r.error ? 'msg err' : 'msg', textContent: r.text }),
      ...(r.link ? [el('a', { href: SERVER_URL, target: '_blank', rel: 'noopener', textContent: r.link })] : []),
    );
  };

  main.onclick = () => {
    if (!panel.hidden) {
      panel.hidden = true;
      return;
    }
    const url = location.href;
    let read: ReturnType<typeof readPage>;
    try {
      read = readPage();
    } catch (e) {
      // 화면을 못 읽어도 링크만으로 "정보 대기 중" 담기는 할 수 있다
      // 못 읽은 이유는 서버의 실패 기록(#27)에 남도록 같이 보낸다
      const readError = e instanceof Error ? e.message : String(e);
      show(
        el('div', { className: 'title', textContent: '상품 정보를 읽지 못했어요' }),
        el('div', { className: 'msg err', textContent: readError }),
        el('div', { className: 'row' }, el('button', { className: 'sub', textContent: '링크만 담기', onclick: () => submit({ url, readError }) })),
      );
      return;
    }

    const { page, preselected } = read;
    let selected = preselected;
    const ok = el('button', { className: 'ok', textContent: '담기' });
    const sizeButtons = page.options.map((size) =>
      el('button', { className: 'size', textContent: size }),
    );
    const refresh = () => {
      sizeButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === selected)));
      ok.disabled = page.options.length > 0 && !selected;
    };
    sizeButtons.forEach((b) => (b.onclick = () => ((selected = b.textContent ?? ''), refresh())));
    ok.onclick = () => submit({ url, page, selectedSize: selected });
    refresh();

    show(
      el('div', { className: 'title', textContent: page.options.length ? '사이즈를 골라주세요' : '피팅룸에 담을까요?' }),
      el('div', { className: 'sizes' }, ...sizeButtons),
      ...(page.sizeTable ? [] : [el('div', { className: 'msg', textContent: '이 상품은 실측표를 찾지 못했어요. 그래도 담을 수 있어요.' })]),
      el('div', { className: 'row' }, ok),
    );
  };

  // 쇼핑몰은 페이지를 새로 불러오지 않고 화면만 바꾸므로, 주소를 보고 버튼을 보이거나 숨긴다
  let last = '';
  const sync = () => {
    if (location.href === last) return;
    last = location.href;
    const onProduct = currentProduct() !== null;
    wrap.hidden = !onProduct;
    panel.hidden = true;
  };
  sync();
  setInterval(sync, 1000);
}

if (!document.getElementById('ibeobom-root')) mount();
