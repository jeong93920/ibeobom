// 화면에서 옮긴 표(dump.js 결과)를 우리 코드로 읽어 보고, 어디서 빠지는지 알려 준다.
// 쓰는 법: node check.mjs <표.json> <top|bottom|outer>
import { readFileSync } from 'node:fs';
import { buildSizeTable } from '../../../../server/parser/page-read.ts';
import { normalizeMeasurementName, normalizeSizeTable } from '../../../../server/size/normalize.ts';

const [file, category] = process.argv.slice(2);
if (!file || !['top', 'bottom', 'outer'].includes(category)) {
  console.error('쓰는 법: node check.mjs <표.json> <top|bottom|outer>');
  process.exit(2);
}
const { sizes = [], tables = [] } = JSON.parse(readFileSync(file, 'utf8'));
if (!tables.length) {
  console.log('화면에 글자로 된 표가 없음. 실측이 그림으로만 있으면 "정보 채우기"로 넣어야 한다.');
  process.exit(1);
}

let found = false;
let bad = false;
tables.forEach(({ headers, rows }, i) => {
  const read = buildSizeTable(headers, rows, sizes);
  const label = `표 ${i + 1} [${headers.map((h) => h.replace(/\s+/g, ' ')).join(' | ').slice(0, 60)}]`;
  if (!read) return console.log(`${label}: 실측표로 읽지 않음`);
  found = true;
  console.log(`${label}: 읽음`);
  for (const r of read.rows) {
    console.log(`  ${r.size}: ${r.measurements.map((m) => `${m.name} ${m.value}`).join(', ')}`);
  }
  const names = [...new Set(read.rows.flatMap((r) => r.measurements.map((m) => m.name)))];
  const unknown = names.filter((n) => normalizeMeasurementName(n) === null);
  if (unknown.length) console.log(`  사이즈 비교에서 모르는 항목: ${unknown.join(', ')}`);
  const result = normalizeSizeTable({ ...read, category });
  if (result.success) return console.log('  사이즈 비교에 쓸 수 있음');
  bad = true;
  console.log(`  사이즈 비교에 쓸 수 없음: ${result.reason}`);
});
if (!found) console.log('실측표로 읽힌 표가 없음');
process.exit(found && !bad ? 0 : 1);
