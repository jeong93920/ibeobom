// 29CM 장바구니 화면 (https://www.29cm.co.kr/order/cart) 읽기 (#25)
// data- 속성이 없어서 장바구니 줄(id="cart-숫자") 안의 상품 링크와 "[컬러]… [사이즈]…" 글자를 읽는다.
// class 이름은 꾸밈용(flex, gap-12 …)이라 기준으로 쓰지 않는다.
import { parseProductUrl } from '../../../server/parser/url.ts';
import { totalFromSelectAll, uniqueRows, type CartRow } from './cart.ts';

export function isCm29CartPage(url: URL): boolean {
  return url.hostname === 'www.29cm.co.kr' && /^\/order\/cart\/?$/.test(url.pathname);
}

// 지금 화면에 그려진 줄만 읽는다. 29CM은 화면 밖 줄을 그리지 않으니 collectCm29Cart로 내려가며 모은다.
export function readCm29CartRows(doc: Document): CartRow[] {
  const rows: CartRow[] = [];
  for (const el of doc.querySelectorAll<HTMLElement>('[id^="cart-"]')) {
    if (!/^cart-\d+$/.test(el.id)) continue;
    const href = el.querySelector('a[href*="/product"]')?.getAttribute('href');
    const ref = href ? parseProductUrl(new URL(href, 'https://www.29cm.co.kr')) : null;
    if (!ref) continue;
    const optionText =
      [...el.querySelectorAll('p')].map((p) => p.textContent?.trim() ?? '').find((t) => /^\[[^\]]+\]/.test(t)) ?? '';
    rows.push({ shop: '29cm', productId: ref.productId, optionText, key: el.id });
  }
  return rows;
}

export function cm29CartTotal(doc: Document): number | null {
  return totalFromSelectAll(doc.body?.textContent ?? '');
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// 화면을 조금씩 내리며 줄을 모은다. 전체 수만큼 모으거나 맨 아래에 닿으면 멈추고, 처음 위치로 돌아간다.
export async function collectCm29Cart(doc: Document, win: Window, stepMs = 250): Promise<{ rows: CartRow[]; total: number | null }> {
  const total = cm29CartTotal(doc);
  const start = win.scrollY;
  const found: CartRow[] = [];
  const add = () => found.push(...readCm29CartRows(doc));

  win.scrollTo(0, 0);
  await wait(stepMs);
  add();
  for (let i = 0; i < 40; i++) {
    if (total !== null && uniqueRows(found).length >= total) break;
    const before = win.scrollY;
    win.scrollBy(0, Math.max(200, win.innerHeight * 0.8));
    await wait(stepMs);
    add();
    if (win.scrollY === before) break; // 맨 아래
  }
  win.scrollTo(0, start);
  return { rows: uniqueRows(found), total };
}
