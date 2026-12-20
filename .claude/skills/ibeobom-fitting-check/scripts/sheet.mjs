// 입힌 옷 그림의 사이즈 순서를 검사하고, 마네킹에 겹친 비교표를 만든다.
// 쓰는 법: node sheet.mjs <옷> <저장할 png> [비교할 커밋]
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const [garment, out, ref] = process.argv.slice(2);
if (!garment || !out) {
  console.error('쓰는 법: node sheet.mjs <옷> <저장할 png> [비교할 커밋]');
  process.exit(2);
}
const sharp = createRequire(join(process.cwd(), 'package.json'))('sharp');
const ROOT = 'web/public/ai-fitting';
const LETTERS = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'];
const rank = (size) => (LETTERS.includes(size) ? LETTERS.indexOf(size) : Number(size));
const CELL = { width: 180, height: 397 };

/** 옷이 있는 곳의 가로, 세로 길이(px) */
async function extent(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let [left, right, top, bottom] = [info.width, -1, info.height, -1];
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++)
      if (data[(y * info.width + x) * 4 + 3] > 128) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
  return { width: right - left + 1, height: bottom - top + 1 };
}

const dress = async (body, layer) =>
  sharp(await sharp(body).composite([{ input: layer }]).png().toBuffer())
    .resize(CELL)
    .png()
    .toBuffer();

function before(path) {
  try {
    return execFileSync('git', ['show', `${ref}:${path}`], { maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null; // 그때는 없던 그림
  }
}

const rows = [];
let bad = 0;
const bodies = readdirSync(ROOT, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
for (const body of bodies) {
  const dir = `${ROOT}/${body}`;
  const sizes = readdirSync(dir)
    .filter((f) => f.startsWith(`${garment}-`))
    .map((f) => f.slice(garment.length + 1, -'.webp'.length))
    .sort((a, b) => rank(a) - rank(b));
  if (!sizes.length) continue;
  const mannequin = readFileSync(`${dir}/mannequin.webp`);
  const now = [];
  const old = [];
  let prev = null;
  for (const size of sizes) {
    const path = `${dir}/${garment}-${size}.webp`;
    const file = readFileSync(path);
    const e = await extent(file);
    // 1%(1cm 안팎)까지는 옷을 오리면서 생기는 차이라 넘어간다
    if (prev && (e.width < prev.width * 0.99 || e.height < prev.height * 0.99)) {
      bad++;
      console.log(`확인 필요  ${body} ${prev.size} ${prev.width}x${prev.height} → ${size} ${e.width}x${e.height}`);
    }
    prev = { ...e, size };
    now.push(await dress(mannequin, file));
    if (ref) {
      const was = before(path);
      old.push(was && (await dress(mannequin, was)));
    }
  }
  console.log(`${body}: ${sizes.join(', ')}`);
  if (ref) rows.push(old);
  rows.push(now);
}
if (!rows.length) {
  console.error(`${garment} 그림이 없어요.`);
  process.exit(2);
}
await sharp({
  create: {
    width: Math.max(...rows.map((r) => r.length)) * CELL.width,
    height: rows.length * CELL.height,
    channels: 3,
    background: '#ffffff',
  },
})
  .composite(rows.flatMap((r, y) => r.flatMap((input, x) => (input ? [{ input, left: x * CELL.width, top: y * CELL.height }] : []))))
  .png()
  .toFile(out);
console.log(bad ? `사이즈 순서를 확인할 곳 ${bad}개` : '사이즈 순서 통과');
console.log(`비교표: ${out}${ref ? ` (몸마다 윗줄 ${ref}, 아랫줄 지금)` : ''}`);
