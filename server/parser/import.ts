import {
  ImportError,
  type ImportRequest,
  type ImportedProduct,
  type PagePayload,
  type ProductCategory,
  type ProductRef,
  type RawSizeTable,
} from './types.ts';
import { fetch29cm } from './cm29.ts';
import { sizesOrTable } from './page-read.ts';
import { isShortLink, resolveShortLink } from './short-link.ts';
import { extractUrl, isShopHost, parseProductUrl } from './url.ts';

type FetchLike = Parameters<typeof resolveShortLink>[1];

// 붙여넣은 글(링크, 앱 공유 문구, 짧은 링크)을 쇼핑몰 + 상품 번호로 바꾼다.
// 쇼핑몰 페이지에는 요청하지 않는다. 짧은 링크일 때만 onelink.me에 한 번 요청한다.
export async function resolveProductRef(text: string, fetchFn?: FetchLike): Promise<ProductRef> {
  const url = extractUrl(text);

  const direct = parseProductUrl(url);
  if (direct) return direct;

  if (isShortLink(url)) return resolveShortLink(url, fetchFn);

  if (isShopHost(url.hostname)) {
    throw new ImportError('NOT_PRODUCT_PAGE', '상품 페이지 링크가 아니에요. 상품을 연 화면의 링크를 붙여넣어 주세요.');
  }
  throw new ImportError('UNSUPPORTED_SHOP', '지금은 무신사와 29CM 상품만 담을 수 있어요.');
}

// 확장 프로그램이 보낸 상품 이미지는 쇼핑몰 이미지 서버 주소만 받는다.
// (나중에 서버가 배경 제거를 위해 이미지를 내려받으므로 아무 주소나 받으면 안 됨)
const IMAGE_HOSTS = ['msscdn.net', 'img.29cm.co.kr'];
const MAX_IMAGES = 30;

function isAllowedImage(src: unknown): src is string {
  if (typeof src !== 'string') return false;
  try {
    const u = new URL(src);
    const host = u.hostname.toLowerCase();
    return (
      u.protocol === 'https:' &&
      IMAGE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))
    );
  } catch {
    return false;
  }
}

function invalid(message: string): never {
  throw new ImportError('INVALID_PAGE_DATA', message);
}

function checkSizeTable(table: unknown): RawSizeTable | null {
  if (table == null) return null;
  const t = table as RawSizeTable;
  if (t.unit !== 'cm' || !Array.isArray(t.rows)) invalid('실측표 형식이 올바르지 않아요.');
  for (const row of t.rows) {
    if (typeof row?.size !== 'string' || !Array.isArray(row.measurements)) {
      invalid('실측표 형식이 올바르지 않아요.');
    }
    for (const m of row.measurements) {
      if (typeof m?.name !== 'string' || typeof m.value !== 'number' || !Number.isFinite(m.value)) {
        invalid('실측표 값이 올바르지 않아요.');
      }
    }
  }
  return { unit: 'cm', rows: t.rows };
}

// 화면의 카테고리 경로("상의 > 반소매 티셔츠")로 대략적인 종류를 정한다.
export function guessCategory(categoryText: string | undefined, name: string): ProductCategory {
  // "니트 비니", "하이탑 스니커즈"처럼 이름에 옷 이름이 섞인 소품은 쇼핑몰 카테고리를 먼저 믿는다
  if (/가방|모자|신발|양말|소품|액세서리|주얼리/.test(categoryText ?? '')) return 'other';
  const text = `${categoryText ?? ''} ${name}`;
  if (/아우터|코트|자켓|재킷|점퍼|블루종|가디건|카디건/.test(text)) return 'outer';
  if (/바지|팬츠|하의|슬랙스|스커트|쇼츠|레깅스/.test(text)) return 'bottom';
  // 데님은 소재 이름이라 셔츠에도 붙는다 ("데님 셔츠"). 상의라는 말이 없을 때만 바지로 본다.
  if (/데님/.test(text) && !/상의|셔츠|블라우스|맨투맨|스웨트|후드|니트|민소매/.test(text)) return 'bottom';
  // 소재 이름이라 바지에도 붙는다 ("플리스 팬츠"). 바지가 아닐 때만 아우터로 본다.
  if (/패딩|플리스|후리스/.test(text)) return 'outer';
  if (/상의|티셔츠|셔츠|니트|스웨터|후드|맨투맨|스웨트|블라우스|탑|민소매|풀오버/.test(text)) return 'top';
  return 'other';
}

const MAX_COLORS = 30;
const MAX_COLOR_NAME = 40;

/** 색상 이름. 화면과 AI 지시문에 들어가는 글자라서 짧게 하고 줄바꿈과 괄호 기호를 뺀다 */
export function cleanColor(v: unknown): string {
  return typeof v === 'string' ? v.replace(/[\r\n{}<>"]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_COLOR_NAME).trim() : '';
}

export function checkPagePayload(page: unknown): PagePayload {
  if (typeof page !== 'object' || page === null) invalid('상품 정보가 비어 있어요.');
  const p = page as Record<string, unknown>;

  const name = typeof p.name === 'string' ? p.name.trim() : '';
  if (!name) invalid('상품 이름을 읽지 못했어요.');
  const brand = typeof p.brand === 'string' ? p.brand.trim() : '';
  const price = typeof p.price === 'number' && Number.isFinite(p.price) ? Math.round(p.price) : NaN;
  if (!(price >= 0)) invalid('가격을 읽지 못했어요.');

  const images = Array.isArray(p.images) ? p.images.filter(isAllowedImage).slice(0, MAX_IMAGES) : [];
  if (images.length === 0) invalid('상품 이미지를 읽지 못했어요.');

  const options = Array.isArray(p.options)
    ? p.options.filter((o): o is string => typeof o === 'string' && o.trim() !== '').map((o) => o.trim())
    : [];

  const colors = Array.isArray(p.colors) ? [...new Set(p.colors.map(cleanColor).filter(Boolean))].slice(0, MAX_COLORS) : [];

  return {
    name,
    brand,
    price,
    images,
    categoryText: typeof p.categoryText === 'string' ? p.categoryText : undefined,
    options,
    // 색상이 하나뿐이면 고를 것이 없다
    ...(colors.length > 1 ? { colors } : {}),
    sizeTable: checkSizeTable(p.sizeTable),
  };
}

// 상품 번호만 알 때 넣는 값. 화면에서는 "정보 대기 중"으로 보여준다.
function pendingProduct(ref: ProductRef): ImportedProduct {
  return {
    info_status: 'pending',
    shop: ref.shop,
    shop_product_id: ref.productId,
    url: ref.canonicalUrl,
    name: '정보 대기 중',
    brand: '',
    price: 0,
    images: [],
    category: 'other',
    options: [],
    size_table: null,
  };
}

// 상품 정보를 어디서 얻었나. 실패 기록(#27)에 쓴다
//  page: 확장 프로그램이 화면에서 읽음 / server_fetch: 서버가 29CM 페이지를 읽음 / link: 링크만 받음
export type ImportSource = 'page' | 'server_fetch' | 'link';

export interface ImportResult {
  product: ImportedProduct;
  selectedSize: string;
  /** 쇼핑몰의 색상 목록과 그중 고른 색상 (색상이 여러 개인 상품만) */
  colors?: string[];
  selectedColor?: string;
  source: ImportSource;
  /** 서버가 29CM 페이지를 못 읽어 "정보 대기 중"으로 담았을 때 그 이유 */
  fetchError?: string;
  /** 확장 프로그램이 화면을 못 읽은 이유 (보낸 경우만) */
  readError?: string;
}

function readyProduct(ref: ProductRef, page: PagePayload): ImportedProduct {
  return {
    info_status: 'ready',
    shop: ref.shop,
    shop_product_id: ref.productId,
    url: ref.canonicalUrl,
    name: page.name,
    brand: page.brand,
    price: page.price,
    images: page.images,
    category: guessCategory(page.categoryText, page.name),
    options: sizesOrTable(page.options, page.sizeTable),
    size_table: page.sizeTable,
  };
}

// POST /api/products/import 요청을 products 테이블에 넣을 값으로 바꾼다.
// - 확장 프로그램이 화면에서 읽은 정보(page)가 있으면 그대로 "ready"
// - 29CM 링크만 있으면 서버가 29CM 페이지를 받아 읽어서 "ready" (#8). 실패하면 "pending"
// - 무신사 링크만 있으면 "pending" (서버가 무신사 페이지를 열면 안 됨, #3)
export async function buildImport(body: unknown, fetchFn?: FetchLike): Promise<ImportResult> {
  if (typeof body !== 'object' || body === null) {
    throw new ImportError('INVALID_REQUEST', '요청 형식이 올바르지 않아요.');
  }
  const req = body as Partial<ImportRequest>;
  if (typeof req.url !== 'string' || req.url.trim() === '') {
    throw new ImportError('INVALID_REQUEST', '상품 링크가 필요해요.');
  }

  const ref = await resolveProductRef(req.url, fetchFn);
  const selectedSize = typeof req.selectedSize === 'string' ? req.selectedSize.trim() : '';
  const readError =
    typeof req.readError === 'string' && req.readError.trim() ? req.readError.trim().slice(0, 200) : undefined;

  if (req.page !== undefined) {
    const page = checkPagePayload(req.page);
    // 색상이 하나뿐인 옷은 고를 색이 없다. 저장하면 다시 담을 때 색이 바뀐 것으로 보고 입힌 그림을 지운다
    const selectedColor = page.colors ? cleanColor(req.selectedColor) : '';
    return {
      product: readyProduct(ref, page),
      selectedSize,
      ...(page.colors ? { colors: page.colors } : {}),
      ...(selectedColor ? { selectedColor } : {}),
      source: 'page',
    };
  }

  let fetchError: string | undefined;
  if (ref.shop === '29cm') {
    try {
      const page = checkPagePayload(await fetch29cm(ref, fetchFn));
      return {
        product: readyProduct(ref, page),
        selectedSize,
        ...(page.colors ? { colors: page.colors } : {}),
        source: 'server_fetch',
        readError,
      };
    } catch (e) {
      // 상품이 없는 경우 등 사용자에게 알려야 하는 오류는 그대로 돌려준다
      if (e instanceof ImportError) throw e;
      // 그 밖에 29CM 페이지를 못 읽으면 담기는 실패시키지 않고 "정보 대기 중"으로 담는다
      fetchError = (e instanceof Error ? e.message : String(e)).slice(0, 200);
      console.warn('[import] 29CM 페이지 읽기 실패, 정보 대기 중으로 담음', ref.productId, fetchError);
    }
  }

  return { product: pendingProduct(ref), selectedSize, source: 'link', fetchError, readError };
}
