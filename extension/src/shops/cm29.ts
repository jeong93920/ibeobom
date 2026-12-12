// 29CM 상품 화면 읽기. 29CM 화면이 바뀌면 이 파일만 고친다.
import type { PagePayload } from '../../../server/parser/types.ts';
import { basicsFromLd, buildSizeTable, findProductLd, isSameProduct, uniqueOptions } from './common.ts';

// 29CM 옵션은 페이지 안 스크립트(self.__next_f.push)에 글자로 들어 있다.
// 예: \"optionItemName\":\"사이즈\",\"optionItemValue\":\"00S\"
// 확장 프로그램은 페이지의 변수에 접근할 수 없어서 스크립트 글자를 읽는다.
export function cm29Options(scriptTexts: string[]): string[] {
  const values: string[] = [];
  const re = /\\?"optionItemName\\?"\s*:\s*\\?"([^"\\]*)\\?"\s*,\s*\\?"optionItemValue\\?"\s*:\s*\\?"([^"\\]+)\\?"/g;
  const groups = new Map<string, string[]>();
  for (const text of scriptTexts) {
    for (const m of text.matchAll(re)) {
      const list = groups.get(m[1]) ?? [];
      list.push(m[2]);
      groups.set(m[1], list);
    }
  }
  const sizeKey = [...groups.keys()].find((k) => /사이즈|size/i.test(k)) ?? (groups.size === 1 ? [...groups.keys()][0] : undefined);
  if (sizeKey) values.push(...groups.get(sizeKey)!);
  return uniqueOptions(values);
}

function readSizeTable(doc: Document) {
  // 29CM 실측표는 대부분 상세 이미지라 글자 표가 있을 때만 읽는다
  const table = [...doc.querySelectorAll('table')].find((t) => /총장|어깨|가슴|허리/.test(t.innerText));
  if (!table || table.rows.length < 2) return null;
  const cells = (r: HTMLTableRowElement) => [...r.cells].map((c) => c.innerText);
  const [head, ...body] = [...table.rows];
  return buildSizeTable(cells(head), body.map(cells));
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

  const scripts = [...doc.querySelectorAll('script:not([src])')]
    .map((s) => s.textContent ?? '')
    .filter((t) => t.includes('optionItemValue'));

  return {
    name: basics.name,
    brand: basics.brand,
    price: basics.price,
    images: basics.images,
    categoryText: basics.categoryText,
    options: cm29Options(scripts),
    sizeTable: readSizeTable(doc),
  };
}
