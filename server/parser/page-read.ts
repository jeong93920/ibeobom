// 쇼핑몰 화면 읽기 공통 도구. DOM 없이 문자열·객체만 다뤄서
// 확장 프로그램(화면에서 읽기)과 서버(29CM 페이지 받아 읽기)가 같이 쓴다.
import type { MeasurementBasis, RawSizeTable } from './types.ts';

type Json = Record<string, unknown>;

// "40.5", " 112 ", "112cm" → 숫자. 숫자가 아니면 null
export function parseCm(text: string): number | null {
  const m = text.trim().replace(/,/g, '').match(/^(\d+(?:\.\d+)?)\s*(cm)?$/i);
  return m ? Number(m[1]) : null;
}

// 측정 항목 이름으로 기준을 정한다. "가슴단면" → flat, "허리둘레" → circumference
export function basisOf(name: string): MeasurementBasis | undefined {
  if (name.includes('단면')) return 'flat';
  if (name.includes('둘레')) return 'circumference';
  return undefined;
}

// 옷을 잰 항목 이름인지. 실측표를 소재 안내 같은 다른 표와 구별하고, 표의 방향을 알아낼 때 쓴다
const MEASURE_NAME =
  /총장|총길이|기장|어깨|가슴|소매|화장|허리|엉덩이|힙|허벅지|밑위|밑단|length|shoulder|chest|sleeve|waist|hip|thigh|rise|hem/i;

// 측정하지 않은 칸 ("-", 빈칸)
function isBlankCell(text: string): boolean {
  return /^[\s\-–—]*$/.test(text);
}

// 표 머리 칸 "1\n총장" → "총장"
function cleanHeader(text: string): string {
  return text.replace(/^\s*\d+\s*\n/, '').replace(/\s+/g, ' ').trim();
}

// 화면의 실측표를 원본 형식으로 바꾼다.
// - 무신사: 숫자만 있는 줄 + 표 위에 따로 있는 사이즈 이름(sizes)
// - 일반 표: 첫 칸이 사이즈 이름인 줄 ("S | 70 | 52"). 바지는 사이즈 이름이 숫자일 때가 많다 ("28 | 103 | 37")
// - 뒤집힌 표: 머리 줄이 사이즈, 첫 칸이 항목 이름 ("총길이 | 107 | 108"). 12/20 29CM 바지에서 확인
// 읽을 수 있는 줄이 하나도 없으면 null
export function buildSizeTable(headers: string[], rows: string[][], sizes: string[] = []): RawSizeTable | null {
  const names = headers.map(cleanHeader);
  const out: RawSizeTable['rows'] = [];

  // 칸마다 숫자, 또는 "-"·빈칸(측정 안 함)이면 읽을 수 있는 줄. 숫자는 하나 이상 있어야 한다
  const readable = (cells: string[]) =>
    cells.every((c) => parseCm(c) !== null || isBlankCell(c)) && cells.some((c) => parseCm(c) !== null);
  const measurementsOf = (cells: string[], itemNames: string[]) =>
    cells.flatMap((c, j) => {
      const value = parseCm(c);
      return value === null ? [] : [{ name: itemNames[j], value, basis: basisOf(itemNames[j]) }];
    });

  const numericRows = rows.filter((r) => r.length === names.length && readable(r));
  if (numericRows.length > 0 && numericRows.length === sizes.length) {
    numericRows.forEach((r, i) => out.push({ size: sizes[i], measurements: measurementsOf(r, names) }));
  } else if (names.slice(1).some((n) => MEASURE_NAME.test(n))) {
    // 첫 칸이 사이즈 이름인 표. 머리 첫 칸("사이즈", "cm" 등)은 항목 이름이 아님.
    // 머리 첫 칸도 항목 이름이면 사이즈 칸이 없는 표라서, 숫자로 시작하는 줄은 사이즈를 알 수 없다
    const noSizeColumn = MEASURE_NAME.test(names[0]);
    const itemNames = names.slice(1);
    for (const r of rows) {
      if (r.length !== names.length) continue;
      const [size, ...cells] = r;
      if (!size.trim() || (noSizeColumn && parseCm(size) !== null) || !readable(cells)) continue;
      out.push({ size: size.trim(), measurements: measurementsOf(cells, itemNames) });
    }
  } else if (!MEASURE_NAME.test(names[0] ?? '')) {
    const items = rows.filter((r) => r.length === names.length && MEASURE_NAME.test(r[0]) && readable(r.slice(1)));
    const itemNames = items.map((r) => cleanHeader(r[0]));
    names.slice(1).forEach((size, i) => {
      const measurements = measurementsOf(items.map((r) => r[i + 1]), itemNames);
      if (size && measurements.length > 0) out.push({ size, measurements });
    });
  }

  for (const row of out) {
    for (const m of row.measurements) if (m.basis === undefined) delete m.basis;
  }
  return out.length > 0 ? { unit: 'cm', rows: out } : null;
}

// JSON-LD 글들 중 Product 항목을 찾는다 (@graph 안에 있어도 됨)
export function findProductLd(texts: string[]): Json | null {
  for (const text of texts) {
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      continue;
    }
    const items = (Array.isArray(data) ? data : [data]).flatMap((d) =>
      d && typeof d === 'object' && Array.isArray((d as Json)['@graph']) ? ((d as Json)['@graph'] as unknown[]) : [d],
    );
    const product = items.find((i) => i && typeof i === 'object' && (i as Json)['@type'] === 'Product');
    if (product) return product as Json;
  }
  return null;
}

function imageUrl(v: unknown): string | null {
  if (typeof v === 'string') return v;
  if (v && typeof v === 'object') {
    const o = v as Json;
    if (typeof o.contentUrl === 'string') return o.contentUrl;
    if (typeof o.url === 'string') return o.url;
  }
  return null;
}

export interface LdBasics {
  name: string;
  brand: string;
  price: number;
  images: string[];
  categoryText?: string;
  // 이 정보가 어느 상품 것인지 확인할 때 쓰는 글자 (url, @id, sku)
  idText: string;
}

// JSON-LD Product에서 이름, 브랜드, 가격, 이미지, 카테고리를 꺼낸다
export function basicsFromLd(p: Json): LdBasics {
  const brand = p.brand;
  const offers = (Array.isArray(p.offers) ? p.offers[0] : p.offers) as Json | undefined;
  const price = Number(offers?.price ?? offers?.lowPrice ?? NaN);
  const images = (Array.isArray(p.image) ? p.image : [p.image]).map(imageUrl).filter((u): u is string => !!u);
  return {
    name: typeof p.name === 'string' ? p.name.trim() : '',
    brand: typeof brand === 'string' ? brand : typeof (brand as Json)?.name === 'string' ? ((brand as Json).name as string) : '',
    price: Number.isFinite(price) ? price : NaN,
    images: [...new Set(images)],
    categoryText: typeof p.category === 'string' ? p.category : undefined,
    idText: [p.url, p['@id'], p.sku, p.productID].filter((x) => typeof x === 'string').join(' '),
  };
}

// 쇼핑몰이 페이지를 새로 불러오지 않고 다른 상품으로 넘어가면, 화면 데이터가 이전 상품 것일 수 있다.
// 상품 번호가 들어 있으면 같은 상품으로 본다. 확인할 정보가 없으면 통과.
export function isSameProduct(idText: string, productId: string): boolean {
  if (!idText) return true;
  return new RegExp(`(^|\\D)${productId}(\\D|$)`).test(idText);
}

// 옵션 이름이 "COLOR:SIZE"처럼 묶이고 값도 "블랙:M"처럼 붙은 상품 (12/18 29CM 리허설)
// 사이즈 자리의 값만 돌려준다. 묶인 옵션이 아니면 null
export function sizeOfCombined(name: string, value: string): string | null {
  return partOfCombined(name, value, /사이즈|size/i);
}

/** 색상 옵션의 이름 */
export const COLOR_NAME = /컬러|색상|색깔|colou?r/i;

/** "COLOR:SIZE" / "블랙:M"에서 색상 자리의 값만. 묶인 옵션이 아니면 null */
export function colorOfCombined(name: string, value: string): string | null {
  return partOfCombined(name, value, COLOR_NAME);
}

function partOfCombined(name: string, value: string, label: RegExp): string | null {
  const names = name.split(':');
  const values = value.split(':');
  if (names.length < 2 || names.length !== values.length) return null;
  const at = names.findIndex((n) => label.test(n));
  return at < 0 ? null : values[at].trim() || null;
}

export function uniqueOptions(values: string[]): string[] {
  return [...new Set(values.map((v) => v.trim()).filter(Boolean))];
}

// 사이즈 목록이 비었으면 실측표의 사이즈로 채운다.
// 29CM 컬러+사이즈 상품은 옵션을 나중에 불러와서 목록이 비지만, 실측표는 화면에 글자로 있는 경우가 있다 (12/13 확인).
// 목록이 있으면 그대로 둔다 (실측표에 없는 사이즈도 살 수 있으므로).
export function sizesOrTable(options: string[], table: RawSizeTable | null): string[] {
  if (options.length || !table) return options;
  return uniqueOptions(table.rows.map((r) => r.size));
}
