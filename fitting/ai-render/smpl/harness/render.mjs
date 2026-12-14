// 3단계: Gemini 렌더 (검수 받은 뒤에만). 결과마다 바로 검사하고, 떨어지면 같은 입력으로 정해 둔 횟수까지만 다시 뽑는다
// 쓰기: node render.mjs <run-id> <garment-id> --ok [--tries 2]
//   garment-id는 garments.local.json(저장소에 올리지 않는 파일)에서 찾는다: { id: { url, desc, details } }
// 비용: 1장 약 55원. 모든 호출은 .spike/log.tsv 와 runs/<id>/runs.jsonl 에 남는다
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
const PV = job.kind === 'pants' ? 'bottom-v1' : 'top-v1';
const prompt = readFileSync(join(HERE, 'prompts', PV + '.txt'), 'utf8').replace('{desc}', G.desc).replace('{details}', G.details);

process.chdir(SPIKE); // gen.mjs는 .spike 기준으로 .env와 log.tsv를 찾는다
const { gen } = await import(join(SPIKE, 'gen.mjs'));
for (let k = 1; k <= tries; k++) {
  const out = join(run, `raw-${gid}-${Date.now()}.png`);
  await gen({ images: [join(run, 'in-green.png'), join(run, 'in-mask.png'), G.url], prompt, out });
  const s = JSON.parse(execFileSync(PY, [join(HERE, 'post.py'), 'check', rid, out], { cwd: HERE, encoding: 'utf8' }).trim().split('\n').pop());
  appendFileSync(join(run, 'runs.jsonl'), JSON.stringify({ at: new Date().toISOString(), garment: gid, prompt: PV, base: job.base, out, try: k, cost_krw: 55, ...s }) + '\n');
  console.log(`${k}번째: ${s.pass ? '합격' : '불합격 - ' + s.fails.join(', ')}`);
  if (s.pass) { writeFileSync(join(run, `best-${gid}.txt`), out); break; }
}
