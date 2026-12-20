// 상품 페이지의 개발자 도구 콘솔에 붙여 넣으면 화면의 표만 JSON으로 나온다. 읽기만 한다.
(() => {
  const clean = (t) => t.replace(/[ \t]+/g, ' ').trim();
  const sizes = [...document.querySelectorAll('[class*="ActualSizeHeaderLi"]')]
    .map((li) => clean(li.innerText))
    .filter((t) => t && t !== 'cm' && t !== '내 사이즈');
  const tables = [...document.querySelectorAll('table')].map((t) => {
    const [headers = [], ...rows] = [...t.rows].map((r) => [...r.cells].map((c) => clean(c.innerText)));
    return { headers, rows };
  });
  const out = JSON.stringify({ sizes, tables }, null, 1);
  console.log(out);
  return out;
})();
