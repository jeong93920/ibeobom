// 무신사 상품 화면 읽기. 무신사 화면이 바뀌면 이 파일만 고친다.
// 서버는 무신사에 요청하지 않는다 (#3). 사용자가 이미 연 화면에서만 읽는다.
import type { PagePayload } from '../../../server/parser/types.ts';
import { basicsFromLd, buildSizeTable, COLOR_NAME, findProductLd, isSameProduct, uniqueOptions } from '../../../server/parser/page-read.ts';

type Json = Record<string, unknown>;

// __NEXT_DATA__ 안의 옵션 묶음. { name: "사이즈", optionValues: [{ name: "S" }, ...] } 모양
function optionGroups(nextData: unknown): { name: string; values: string[] }[] {
  const groups: { name: string; values: string[] }[] = [];
  const walk = (o: unknown, depth: number) => {
    if (!o || typeof o !== 'object' || depth > 12) return;
    const j = o as Json;
    if (typeof j.name === 'string' && Array.isArray(j.optionValues)) {
      groups.push({
        name: j.name,
        values: (j.optionValues as Json[]).filter((v) => v?.isDeleted !== true).map((v) => String(v?.name ?? '')),
      });
      return;
    }
    for (const v of Object.values(j)) walk(v, depth + 1);
  };
  walk(nextData, 0);
  return groups;
}

/** 옵션 묶음에서 사이즈 값 */
export function musinsaOptions(nextData: unknown): string[] {
  const groups = optionGroups(nextData);
  const size = groups.find((g) => /사이즈|size/i.test(g.name)) ?? (groups.length === 1 ? groups[0] : undefined);
  return size ? uniqueOptions(size.values) : [];
}

/** 옵션 묶음에서 색상 이름. 사이즈 묶음이 따로 있을 때만 (묶음이 하나뿐이면 위에서 사이즈 자리에 쓴다) */
export function musinsaColors(nextData: unknown): string[] {
  const groups = optionGroups(nextData);
  const color = groups.length > 1 ? groups.find((g) => COLOR_NAME.test(g.name)) : undefined;
  return color ? uniqueOptions(color.values) : [];
}

// 화면에 보이는 할인가. JSON-LD의 가격은 할인 전 원가일 때가 있어서 __NEXT_DATA__의 meta.data에서 먼저 읽는다 (#3 조사).
// 다른 상품의 데이터가 남아 있거나 값이 없으면 null
export function musinsaFinalPrice(pageProps: unknown, productId: string): number | null {
  const data = (pageProps as { meta?: { data?: Json } } | null | undefined)?.meta?.data;
  if (!data || (data.goodsNo !== undefined && String(data.goodsNo) !== productId)) return null;
  const price = (data.goodsPrice as Json | null | undefined)?.finalPrice;
  return typeof price === 'number' && Number.isFinite(price) && price > 0 ? price : null;
}

function readNextData(doc: Document): unknown {
  const text = doc.getElementById('__NEXT_DATA__')?.textContent;
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function readSizeTable(doc: Document) {
  // 실측표: 머리 줄(항목 이름) + 숫자 줄. 사이즈 이름(S, M, ...)은 표 위의 목록에 따로 있다
  const table =
    doc.querySelector<HTMLTableElement>('[class*="ActualSizeTable"] table') ??
    [...doc.querySelectorAll('table')].find((t) => /총장|어깨|가슴|허리/.test(t.rows[0]?.innerText ?? ''));
  if (!table || table.rows.length < 2) return null;

  const cells = (r: HTMLTableRowElement) => [...r.cells].map((c) => c.innerText);
  const [head, ...body] = [...table.rows];
  const sizes = [...doc.querySelectorAll<HTMLElement>('[class*="ActualSizeHeaderLi"]')]
    .map((li) => li.innerText.trim())
    .filter((t) => t && t !== 'cm' && t !== '내 사이즈');
  return buildSizeTable(cells(head), body.map(cells), sizes);
}

// 사용자가 무신사 화면에서 이미 고른 사이즈 (옵션 줄의 "옵션 삭제" 버튼 옆 글자)
export function readMusinsaSelectedSize(doc: Document, options: string[]): string {
  for (const btn of doc.querySelectorAll('button[aria-label="옵션 삭제"]')) {
    const text = (btn.parentElement as HTMLElement | null)?.innerText ?? '';
    const parts = text.split(/[\n/]/).map((s) => s.trim());
    const hit = options.find((o) => parts.includes(o));
    if (hit) return hit;
  }
  return '';
}

export function readMusinsa(doc: Document, productId: string): PagePayload {
  const ldTexts = [...doc.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent ?? '');
  const nextData = readNextData(doc);
  const pageProps = (nextData as { props?: { pageProps?: Json } } | null)?.props?.pageProps;
  if (pageProps?.productJsonLd) ldTexts.unshift(JSON.stringify(pageProps.productJsonLd));

  const ld = findProductLd(ldTexts);
  if (!ld) throw new Error('상품 정보를 찾지 못했어요.');
  const basics = basicsFromLd(ld);
  if (!isSameProduct(basics.idText, productId)) {
    throw new Error('다른 상품의 정보가 남아 있어요. 페이지를 새로고침한 뒤 다시 눌러주세요.');
  }

  return {
    name: basics.name,
    brand: basics.brand,
    price: musinsaFinalPrice(pageProps, productId) ?? basics.price,
    images: basics.images,
    categoryText: basics.categoryText,
    options: musinsaOptions(pageProps?.dehydratedState),
    colors: musinsaColors(pageProps?.dehydratedState),
    sizeTable: readSizeTable(doc),
  };
}
