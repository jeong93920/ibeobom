// 입어봄 로고 만들기: Pretendard ExtraBold 글자 모양을 도형(path)으로 바꾸고 파란 점을 붙인다.
// 글자를 도형으로 바꿔 두니 글꼴이 없는 컴퓨터에서도 똑같이 보인다.
// Pretendard는 SIL Open Font License라 로고에 써도 된다 (https://github.com/orioncactus/pretendard).
//
// 다시 만들 때 (저장소 루트에서):
//   npm i --prefix /tmp/ot opentype.js@1
//   OPENTYPE=/tmp/ot/node_modules/opentype.js node scripts/make-logo.mjs Pretendard-ExtraBold.otf
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const opentype = require(process.env.OPENTYPE ?? 'opentype.js');
const font = opentype.loadSync(process.argv[2] ?? 'Pretendard-ExtraBold.otf');

const BLUE = '#0078FF';
const OUT = 'web/public/brand/', APP = 'web/src/app/';
const SIZE = 100, TRACK = -0.02 * SIZE; // 자간 -2%

// 글자를 한 자씩 놓으면서 path로 바꾼다
function textPath(text, size = SIZE, track = TRACK) {
  let x = 0, d = '';
  for (const ch of text) {
    const g = font.charToGlyph(ch);
    d += g.getPath(x, 0, size).toPathData(2);
    x += (g.advanceWidth / font.unitsPerEm) * size + track;
  }
  const p = new opentype.Path(); // 실제 잉크 범위를 재기 위해 다시 만든다
  let x2 = 0;
  for (const ch of text) { const g = font.charToGlyph(ch); p.extend(g.getPath(x2, 0, size)); x2 += (g.advanceWidth / font.unitsPerEm) * size + track; }
  return { d, box: p.getBoundingBox() };
}

const svg = (vb, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" aria-label="입어봄">${body}</svg>\n`;
const r2 = (n) => Math.round(n * 100) / 100;

// 가로 로고: 입어봄 + 마침표 자리에 파란 점 (밑선은 글자 바닥에 맞춘다)
const word = textPath('입어봄');
const R = 0.11 * SIZE, gap = 0.07 * SIZE;
const dotX = word.box.x2 + gap + R, dotY = word.box.y2 - R;
const pad = 2, minX = word.box.x1 - pad, minY = word.box.y1 - pad;
const W = dotX + R + pad - minX, H = word.box.y2 + pad - minY;
const vb = `${r2(minX)} ${r2(minY)} ${r2(W)} ${r2(H)}`;
const lockup = (fg) => svg(vb, `<path fill="${fg}" d="${word.d}"/><circle cx="${r2(dotX)}" cy="${r2(dotY)}" r="${r2(R)}" fill="${BLUE}"/>`);
writeFileSync(OUT + 'logo.svg', lockup('#111111'));
writeFileSync(OUT + 'logo-white.svg', lockup('#FFFFFF'));

// 아이콘: 검은 사각형 가운데에 "입", 오른쪽 아래에 파란 점
const one = textPath('입', 62, 0);
const gw = one.box.x2 - one.box.x1, gh = one.box.y2 - one.box.y1, ir = 6.5;
const tx = (100 - (gw + 4 + ir * 2)) / 2 - one.box.x1, ty = (100 - gh) / 2 - one.box.y1;
const icon = (rx) => svg('0 0 100 100', `<rect width="100" height="100" rx="${rx}" fill="#000"/><path fill="#FFF" transform="translate(${r2(tx)} ${r2(ty)})" d="${one.d}"/><circle cx="${r2(tx + one.box.x2 + 4 + ir)}" cy="${r2(ty + one.box.y2 - ir)}" r="${ir}" fill="${BLUE}"/>`);
writeFileSync(APP + 'icon.svg', icon(22));
writeFileSync(OUT + 'icon-square.svg', icon(0)); // apple-icon.png는 이 파일을 180px로 바꿔서 만든다
console.log('ok', vb);
