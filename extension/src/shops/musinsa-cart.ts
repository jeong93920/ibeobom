// 무신사 장바구니 화면 (https://www.musinsa.com/order/cart) 읽기 (#25)
// 상품 링크에 붙은 분석용 data- 속성을 읽는다. 화면 글자나 class 이름보다 덜 바뀐다.
// 아래 추천·광고 상품은 data-item-list-id가 cart_rec_one, cart_rec_two, ad_goods라서 cart_list만 고른다.
import { uniqueRows, type CartRow } from './cart.ts';

export function isMusinsaCartPage(url: URL): boolean {
  return url.hostname === 'www.musinsa.com' && /^\/orders?\/cart\/?$/.test(url.pathname);
}

export function readMusinsaCart(doc: Document): CartRow[] {
  const links = doc.querySelectorAll<HTMLAnchorElement>('a[data-item-list-id="cart_list"][data-item-id]');
  const rows = [...links].map((a): CartRow => {
    const productId = a.dataset.itemId?.trim() ?? '';
    // data-item-variant가 없으면 같은 상품 칸의 "M / 1개" 글자를 쓴다
    const optionText =
      a.dataset.itemVariant?.trim() ||
      a.closest('[class*="GoodsItemContainer"]')?.querySelector('[class*="GoodsOption"]')?.textContent?.trim() ||
      '';
    return { shop: 'musinsa', productId, optionText, key: `${productId}|${optionText}` };
  });
  return uniqueRows(rows);
}
