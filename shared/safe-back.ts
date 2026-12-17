// 저장 뒤 돌아갈 주소(?back=)를 우리 사이트 안의 경로로만 받는다 (#27)
// 다른 사이트로 보내는 링크를 만들어 악용하는 것(open redirect)을 막는다.
//
// "/"로 시작하는지 글자만 보면 "/\t/evil.example"처럼 탭·줄바꿈을 넣은 주소가 통과한다.
// 브라우저는 주소를 읽을 때 탭·줄바꿈을 지우므로 "//evil.example", 즉 다른 사이트가 된다.
// 그래서 브라우저와 같은 방식(URL)으로 한 번 해석해서 같은 사이트인지 본다.

const BASE = 'http://ibeobom.invalid';

export function safeBack(back: string | string[] | undefined, fallback = '/'): string {
  const b = Array.isArray(back) ? back[0] : back;
  if (!b || !b.startsWith('/')) return fallback;
  let url: URL;
  try {
    url = new URL(b, BASE);
  } catch {
    return fallback;
  }
  if (url.origin !== BASE) return fallback;
  // "/.//evil.example"은 정리하면 "//evil.example", 즉 다른 사이트가 된다
  if (url.pathname.startsWith('//')) return fallback;
  return `${url.pathname}${url.search}${url.hash}`;
}
