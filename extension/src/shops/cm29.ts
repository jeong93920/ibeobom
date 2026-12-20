// 29CM 상품 화면 읽기. 29CM 화면이 바뀌면 이 파일과 server/parser/cm29.ts를 고친다.
// 옵션 읽기(cm29Options)는 서버와 같이 쓴다.
import type { PagePayload } from '../../../server/parser/types.ts';
import { cm29ColorsFromApi, cm29Images, cm29Options, cm29OptionsFromApi, cm29OptionsUrl } from '../../../server/parser/cm29.ts';
import { basicsFromLd, buildSizeTable, findProductLd, isSameProduct, sizesOrTable } from '../../../server/parser/page-read.ts';

function readSizeTable(doc: Document) {
  // 29CM 실측표는 대부분 상세 이미지라 글자 표가 있을 때만 읽는다.
  // 소재·제조연월 안내도 표라서, 실측표로 읽히는 첫 번째 표를 쓴다
  const cells = (r: HTMLTableRowElement) => [...r.cells].map((c) => c.innerText);
  for (const table of doc.querySelectorAll('table')) {
    if (table.rows.length < 2) continue;
    const [head, ...body] = [...table.rows];
    const read = buildSizeTable(cells(head), body.map(cells));
    if (read) return read;
  }
  return null;
}

const OPTIONS_TIMEOUT_MS = 5000;

// 실측표를 기다리며 화면을 여러 번 다시 읽어도 옵션 목록은 상품마다 한 번만 받는다
interface Cm29Choices {
  sizes: string[];
  colors: string[];
}
const NONE: Cm29Choices = { sizes: [], colors: [] };
const optionsByProduct = new Map<string, Promise<Cm29Choices>>();

/** 29CM이 화면이 뜬 뒤 따로 불러오는 옵션 목록에서 사이즈와 색상. 못 읽으면 빈 목록 (사이즈 없이 담고 "정보 채우기"로) */
export function read29cmOptions(productId: string): Promise<Cm29Choices> {
  let options = optionsByProduct.get(productId);
  if (!options) {
    options = fetch29cmOptions(productId);
    optionsByProduct.set(productId, options);
  }
  return options;
}

async function fetch29cmOptions(productId: string): Promise<Cm29Choices> {
  try {
    const res = await fetch(cm29OptionsUrl(productId), {
      credentials: 'omit',
      signal: AbortSignal.timeout(OPTIONS_TIMEOUT_MS),
    });
    if (!res.ok) return NONE;
    const json: unknown = await res.json();
    return { sizes: cm29OptionsFromApi(json), colors: cm29ColorsFromApi(json) };
  } catch {
    return NONE;
  }
}

export function read29cm(doc: Document, productId: string): PagePayload {
  const ld = findProductLd(
    [...doc.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent ?? ''),
  );
  if (!ld) throw new Error('상품 정보를 찾지 못했어요.');
  const basics = basicsFromLd(ld);
  if (!isSameProduct(basics.idText, productId)) {
    throw new Error('다른 상품의 정보가 남아 있어요. 페이지를 새로고침한 뒤 다시 눌러주세요.');
  }

  const texts = [...doc.querySelectorAll('script:not([src])')].map((s) => s.textContent ?? '');
  const scripts = texts.filter((t) => t.includes('optionItemValue'));

  const sizeTable = readSizeTable(doc);
  return {
    name: basics.name,
    brand: basics.brand,
    price: basics.price,
    images: cm29Images(texts.filter((t) => t.includes('itemImages')), basics.images),
    categoryText: basics.categoryText,
    // 컬러+사이즈 상품은 옵션이 비어서, 실측표가 있으면 그 사이즈로 사이즈 고르기를 보여 준다
    options: sizesOrTable(cm29Options(scripts), sizeTable),
    sizeTable,
  };
}
