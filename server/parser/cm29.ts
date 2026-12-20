// 29CM 상품 페이지 읽기 (#8)
// 29CM은 robots.txt가 상품 페이지 수집을 허용해서(#3) 링크만 받아도 서버가 페이지를 받아 읽는다.
// 화면 스크립트 글자에서 읽는 부분은 확장 프로그램(extension/src/shops/cm29.ts)과 같이 쓴다.
import { basicsFromLd, COLOR_NAME, colorOfCombined, findProductLd, isSameProduct, sizeOfCombined, uniqueOptions } from './page-read.ts';
import { ImportError, type PagePayload, type ProductRef } from './types.ts';

export type FetchLike = (input: URL, init: RequestInit) => Promise<Response>;

const TIMEOUT_MS = 8000;
const OPTIONS_TIMEOUT_MS = 3000;
const MAX_HTML_BYTES = 3 * 1024 * 1024;
const USER_AGENT = 'ibeobom/0.1 (+https://github.com/jeong93920/ibeobom)';

// 29CM 옵션은 페이지 안 스크립트(self.__next_f.push)에 글자로 들어 있다.
// 예: \"optionItemName\":\"사이즈\",\"optionItemValue\":\"00S\"
function optionPairs(scriptTexts: string[]): { name: string; value: string }[] {
  const re = /\\?"optionItemName\\?"\s*:\s*\\?"([^"\\]*)\\?"\s*,\s*\\?"optionItemValue\\?"\s*:\s*\\?"([^"\\]+)\\?"/g;
  return scriptTexts.flatMap((text) => [...text.matchAll(re)].map((m) => ({ name: m[1], value: m[2] })));
}

/**
 * 상품 사진을 모두 모은다. JSON-LD에는 앞의 3장만 있어서 색이 여러 개인 옷은 다른 색 사진이 빠진다.
 * 화면 스크립트의 itemImages에는 다 들어 있다. 다른 상품의 목록을 잘못 읽지 않게, 이미 읽은 사진이 들어 있는 목록만 쓴다.
 * 못 찾으면 이미 읽은 사진을 그대로 돌려준다.
 */
export function cm29Images(scriptTexts: string[], known: string[]): string[] {
  const path = (src: string) => src.replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  const knownPaths = new Set(known.map(path));
  for (const raw of scriptTexts) {
    const text = raw.replaceAll('\\"', '"');
    for (const { index } of text.matchAll(/"itemImages"\s*:\s*\[/g)) {
      const start = text.indexOf('[', index);
      let depth = 0;
      let end = start;
      for (; end < text.length; end++) {
        if (text[end] === '[') depth++;
        else if (text[end] === ']' && --depth === 0) break;
      }
      const paths = [...text.slice(start, end).matchAll(/"imageUrl"\s*:\s*"([^"]+)"/g)].map((m) => path(m[1])).filter((p) => p.startsWith('/item/'));
      if (!paths.some((p) => knownPaths.has(p))) continue;
      const more = [...new Set(paths)].filter((p) => !knownPaths.has(p)).map((p) => `https://img.29cm.co.kr${p}`);
      return [...known, ...more];
    }
  }
  return known;
}

/** 페이지 안 옵션에서 사이즈 */
export function cm29Options(scriptTexts: string[]): string[] {
  const groups = new Map<string, string[]>();
  for (const { name, value } of optionPairs(scriptTexts)) {
    // "COLOR:SIZE" / "블랙:M"이면 사이즈 값만 사이즈 묶음에 넣는다
    const size = sizeOfCombined(name, value);
    const key = size === null ? name : '사이즈';
    const list = groups.get(key) ?? [];
    list.push(size ?? value);
    groups.set(key, list);
  }
  const keys = [...groups.keys()];
  const sizeKey = keys.find((k) => /사이즈|size/i.test(k)) ?? (keys.length === 1 ? keys[0] : undefined);
  return sizeKey ? uniqueOptions(groups.get(sizeKey)!) : [];
}

/** 페이지 안 옵션에서 색상. 색상만 고르는 상품은 cm29Options가 사이즈 자리에 쓰므로 뺀다 */
export function cm29Colors(scriptTexts: string[]): string[] {
  const pairs = optionPairs(scriptTexts);
  if (new Set(pairs.map((p) => p.name)).size === 1 && !pairs[0].name.includes(':')) return [];
  return uniqueOptions(
    pairs.flatMap(({ name, value }) => colorOfCombined(name, value) ?? (COLOR_NAME.test(name) && !name.includes(':') ? value : [])),
  );
}

// 12/18 확인: 29CM이 옵션을 페이지 안에 넣지 않고 화면이 뜬 뒤 아래 주소에서 따로 불러온다.
// 확장 프로그램은 29CM 화면에서, 서버는 링크로 담을 때 이 주소를 읽는다 (화면이 부르는 것과 같은 요청).
export function cm29OptionsUrl(productId: string): string {
  return `https://bff-api.29cm.co.kr/api/v6/product-detail/${encodeURIComponent(productId)}/options`;
}

interface Cm29OptionNode {
  title?: unknown;
  list?: unknown;
}

// 응답 모양: { data: { layout: ["컬러", "사이즈"], list: [{ title: "블랙", list: [{ title: "M" }, …] }, …] } }
// layout 순서대로 한 단계씩 안으로 들어간다. 사이즈 단계의 title을 모은다.
export function cm29OptionsFromApi(json: unknown): string[] {
  const data = (json as { data?: { layout?: unknown; list?: unknown } } | null)?.data;
  const layout = Array.isArray(data?.layout) ? data.layout.map(String) : [];
  let depth = layout.findIndex((name) => /사이즈|size/i.test(name));
  if (depth < 0 && layout.length === 1) depth = 0;
  if (depth < 0) return [];
  return uniqueOptions(titlesAt(data?.list, depth).map((t) => sizeOfCombined(layout[depth], t) ?? t));
}

/** 같은 응답에서 색상 이름 */
export function cm29ColorsFromApi(json: unknown): string[] {
  const data = (json as { data?: { layout?: unknown; list?: unknown } } | null)?.data;
  const layout = Array.isArray(data?.layout) ? data.layout.map(String) : [];
  const depth = layout.findIndex((name) => COLOR_NAME.test(name));
  if (depth < 0) return [];
  // 옵션이 색상 하나뿐이면 cm29OptionsFromApi가 이미 사이즈 자리에 넣는다 (cm29Colors와 같은 규칙)
  if (layout.length === 1 && !layout[0].includes(':')) return [];
  return uniqueOptions(titlesAt(data?.list, depth).map((t) => colorOfCombined(layout[depth], t) ?? t));
}

// 옵션 묶음에서 depth번째 단계의 title을 모은다
function titlesAt(root: unknown, depth: number): string[] {
  const titles: string[] = [];
  const walk = (list: unknown, level: number) => {
    if (!Array.isArray(list)) return;
    for (const node of list as Cm29OptionNode[]) {
      if (level === depth) {
        if (typeof node?.title === 'string') titles.push(node.title);
      } else {
        walk(node?.list, level + 1);
      }
    }
  };
  walk(root, 0);
  return titles;
}

// HTML에서 JSON-LD 스크립트 내용만 꺼낸다
export function ldScriptsFromHtml(html: string): string[] {
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  return [...html.matchAll(re)].map((m) => m[1]);
}

// 29CM 상품 페이지 HTML → 화면 정보. 실측표는 대부분 상세 이미지라 서버에서는 읽지 않는다.
// 옵션이 두 개 이상(컬러 + 사이즈)인 상품은 페이지가 옵션을 나중에 불러와서 options가 빈다.
export function parse29cmHtml(html: string, productId: string): PagePayload {
  const ld = findProductLd(ldScriptsFromHtml(html));
  if (!ld) throw new Error('29CM 페이지에서 상품 정보를 찾지 못함');
  const basics = basicsFromLd(ld);
  if (!isSameProduct(basics.idText, productId)) throw new Error('29CM 페이지의 상품 번호가 다름');
  return {
    name: basics.name,
    brand: basics.brand,
    price: basics.price,
    images: cm29Images([html], basics.images),
    categoryText: basics.categoryText,
    options: cm29Options([html]),
    colors: cm29Colors([html]),
    sizeTable: null,
  };
}

// 29CM 상품 페이지를 한 번 받아 읽는다. 다른 주소로 넘어가면(리다이렉트) 따라가지 않고 실패로 본다.
export async function fetch29cm(ref: ProductRef, fetchFn: FetchLike = fetch): Promise<PagePayload> {
  const url = new URL(ref.canonicalUrl);
  if (ref.shop !== '29cm' || url.hostname !== 'www.29cm.co.kr' || url.protocol !== 'https:') {
    throw new ImportError('UNSUPPORTED_SHOP', '29CM 상품만 서버에서 읽을 수 있어요.');
  }

  const res = await fetchFn(url, {
    redirect: 'manual',
    headers: { 'user-agent': USER_AGENT, accept: 'text/html' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 404) {
    throw new ImportError('NOT_PRODUCT_PAGE', '29CM에서 이 상품을 찾을 수 없어요. 판매가 끝났거나 링크가 틀렸을 수 있어요.');
  }
  if (res.status !== 200) throw new Error(`29CM 응답 ${res.status}`);
  const length = Number(res.headers.get('content-length') ?? 0);
  if (length > MAX_HTML_BYTES) throw new Error('29CM 페이지가 너무 큼');

  const html = await res.text();
  if (html.length > MAX_HTML_BYTES) throw new Error('29CM 페이지가 너무 큼');
  const page = parse29cmHtml(html, ref.productId);
  if (page.options.length > 0 && page.colors?.length) return page;

  // 옵션이 페이지 안에 없는 상품은 29CM 화면이 따로 부르는 옵션 목록에서 채운다
  const { sizes, colors } = await fetch29cmChoices(ref.productId, fetchFn);
  return {
    ...page,
    options: page.options.length > 0 ? page.options : sizes,
    colors: page.colors?.length ? page.colors : colors,
  };
}

// 못 읽어도 옷은 담을 수 있으니 실패하면 빈 목록 (정보 채우기에서 직접 적는다)
async function fetch29cmChoices(productId: string, fetchFn: FetchLike): Promise<{ sizes: string[]; colors: string[] }> {
  try {
    const res = await fetchFn(new URL(cm29OptionsUrl(productId)), {
      redirect: 'manual',
      headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
      signal: AbortSignal.timeout(OPTIONS_TIMEOUT_MS),
    });
    if (res.status !== 200) return { sizes: [], colors: [] };
    const json: unknown = await res.json();
    return { sizes: cm29OptionsFromApi(json), colors: cm29ColorsFromApi(json) };
  } catch {
    return { sizes: [], colors: [] };
  }
}
