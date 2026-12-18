// 3단계: Gemini 렌더 (검수 받은 뒤에만). 결과마다 바로 검사하고, 떨어지면 같은 입력으로 정해 둔 횟수까지만 다시 뽑는다
// 쓰기: node render.mjs <run-id> <garment-id> --ok [--tries 2]
//   garment-id는 garments.local.json(저장소에 올리지 않는 파일)에서 찾는다: { id: { url, desc, details } }
// 비용: 1장 약 55원(--model로 더 높은 모델이면 97원, 195원). 모든 호출은 .spike/log.tsv 와 runs/<id>/runs.jsonl 에 남는다
import { readFileSync, existsSync, appendFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SPIKE = join(HERE, '..', '..');
const PY = process.env.HARNESS_PY || 'python3';
const [rid, gid] = process.argv.slice(2);
const ok = process.argv.includes('--ok');
const tries = Number(process.argv[process.argv.indexOf('--tries') + 1]) || 2;
if (!rid || !gid) throw new Error('쓰기: node render.mjs <run-id> <garment-id> --ok [--tries 2]');
if (!ok) { console.log('검수 받은 뒤 --ok 를 붙여 실행하세요 (Gemini를 부르지 않았습니다)'); process.exit(0); }

const run = join(HERE, 'runs', rid);
const G = JSON.parse(readFileSync(join(HERE, 'garments.local.json'), 'utf8'))[gid];
if (!G) throw new Error('garments.local.json에 없는 옷: ' + gid);
const job = JSON.parse(readFileSync(join(run, 'job.json'), 'utf8'));
// v4: 윤곽선을 그린 초록 마네킹 1장 + 상품 사진만 보낸다 (흰 자리 마스크와 높이 표시는 AI가 무시했다)
// v5(기본): 옷 윤곽 안을 옷 색으로 미리 칠한 마네킹 1장 + 상품 사진. 높이는 배꼽·무릎 기준 cm로 지시문에 적는다
//   (선·마스크로 알려 주면 AI가 상품 사진 속 모델 기준 높이로 그렸다. 칠해 둔 덩어리는 위치를 지킨다)
const FILL = !process.argv.includes('--v4') && G.color && existsSync(join(run, 'in-rows.json'));
const GUIDE = !FILL && existsSync(join(run, 'in-guide.png'));
const PV = (job.kind === 'pants' ? 'bottom' : 'top') + (FILL ? '-v5' : GUIDE ? '-v4' : '-v3');
// --model: gemini-2.5-flash-image(기본, 약 55원) / gemini-3.1-flash-image-preview(약 97원) / gemini-3-pro-image-preview(약 195원)
const MODEL = process.argv.includes('--model') ? process.argv[process.argv.indexOf('--model') + 1] : 'gemini-2.5-flash-image';
const COST = /3-pro/.test(MODEL) ? 195 : /3\.1-flash/.test(MODEL) ? 97 : 55;
let prompt = readFileSync(join(HERE, 'prompts', PV + '.txt'), 'utf8').replace('{desc}', G.desc).replace('{details}', G.details);
const PRO = /3-pro/.test(MODEL);   // pro는 9:16을 768x1376으로 돌려준다: 아래를 늘린 입력을 보내고 결과 위 1344줄만 쓴다
if (FILL) {
  const h = JSON.parse(execFileSync(PY, [join(HERE, 'fill.py'), run, G.color.join(',')], { cwd: HERE, encoding: 'utf8', env: { ...process.env, FILL_FLAT: job.kind === 'pants' ? '0' : '1' } }).trim().split('\n').pop());
  prompt = prompt.replace('{waist}', h.waist || '').replace('{hem}', h.hem).replace('{hem_top}', h.hem);
}
if (process.argv.includes('--show-prompt')) { console.log(prompt); process.exit(0); }

process.chdir(SPIKE); // gen.mjs는 .spike 기준으로 .env와 log.tsv를 찾는다
const { gen } = await import(join(SPIKE, 'gen.mjs'));
for (let k = 1; k <= tries; k++) {
  const out = join(run, `raw-${gid}-${Date.now()}.png`);
  const imgs = FILL ? [join(run, PRO ? 'in-fill-pad.png' : 'in-fill.png'), G.url] : GUIDE ? [join(run, 'in-guide.png'), G.url] : [join(run, 'in-green.png'), join(run, 'in-mask.png'), G.url];
  await gen({ model: MODEL, images: imgs, prompt, out });
  // 크기가 다르면(pro 1376) 원본은 -full로 남기고 위 1344줄(768 폭)로 맞춘다
  execFileSync(PY, ['-c', `import sys; from PIL import Image; p=sys.argv[1]; im=Image.open(p)
if im.size != (768, 1344):
    im.save(p.replace('.png', '-full.png')); im = im.resize((768, round(im.height * 768 / im.width))); im.crop((0, 0, 768, 1344)).save(p)`, out]);
  const s = JSON.parse(execFileSync(PY, [join(HERE, 'post.py'), 'check', rid, out], { cwd: HERE, encoding: 'utf8' }).trim().split('\n').pop());
  appendFileSync(join(run, 'runs.jsonl'), JSON.stringify({ at: new Date().toISOString(), garment: gid, prompt: PV, model: MODEL, base: job.base, out, try: k, cost_krw: COST, ...s }) + '\n');
  console.log(`${k}번째: ${s.pass ? '합격' : '불합격 - ' + s.fails.join(', ')}`);
  if (s.pass) { writeFileSync(join(run, `best-${gid}.txt`), out); break; }
}
