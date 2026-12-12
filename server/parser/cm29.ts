// 29CM 상품 페이지 읽기 (#8)
// 29CM은 robots.txt가 상품 페이지 수집을 허용해서(#3) 링크만 받아도 서버가 페이지를 받아 읽는다.
// 화면 스크립트 글자에서 읽는 부분은 확장 프로그램(extension/src/shops/cm29.ts)과 같이 쓴다.
import { uniqueOptions } from './page-read.ts';

// 29CM 옵션은 페이지 안 스크립트(self.__next_f.push)에 글자로 들어 있다.
// 예: \"optionItemName\":\"사이즈\",\"optionItemValue\":\"00S\"
export function cm29Options(scriptTexts: string[]): string[] {
  const re = /\\?"optionItemName\\?"\s*:\s*\\?"([^"\\]*)\\?"\s*,\s*\\?"optionItemValue\\?"\s*:\s*\\?"([^"\\]+)\\?"/g;
  const groups = new Map<string, string[]>();
  for (const text of scriptTexts) {
    for (const m of text.matchAll(re)) {
      const list = groups.get(m[1]) ?? [];
      list.push(m[2]);
      groups.set(m[1], list);
    }
  }
  const keys = [...groups.keys()];
  const sizeKey = keys.find((k) => /사이즈|size/i.test(k)) ?? (keys.length === 1 ? keys[0] : undefined);
  return sizeKey ? uniqueOptions(groups.get(sizeKey)!) : [];
}
