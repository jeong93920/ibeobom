// Gemini 이미지 생성 도우미. 입력: 글 + 이미지(경로 또는 URL), 출력: PNG 파일
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
// Vertex AI 경로: gcloud 로그인 토큰으로 무료 체험 크레딧 프로젝트에서 부른다 (토큰은 출력하지 않음)
// 프로젝트 ID는 저장소 밖 .env의 GCP_PROJECT에서 읽는다
import { existsSync } from 'node:fs';
const envFile = ['.env', '../.env', '../../.env'].find((f) => existsSync(f));
const PROJECT = process.env.GCP_PROJECT ?? (envFile && readFileSync(envFile, 'utf8').match(/^GCP_PROJECT=(.+)$/m)?.[1].trim());
if (!PROJECT) throw new Error('.env에 GCP_PROJECT가 없습니다');
let token, tokenAt = 0;
function getToken() {
  if (!token || Date.now() - tokenAt > 30 * 60 * 1000) {
    token = execFileSync(homedir() + '/google-cloud-sdk/bin/gcloud', ['auth', 'application-default', 'print-access-token'], { encoding: 'utf8' }).trim();
    tokenAt = Date.now();
  }
  return token;
}
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';

export async function imagePart(src) {
  let buf, mime = 'image/png';
  if (/^https?:/.test(src)) {
    const r = await fetch(src);
    if (!r.ok) throw new Error('이미지 받기 실패 ' + src);
    buf = Buffer.from(await r.arrayBuffer());
    mime = r.headers.get('content-type')?.split(';')[0] || 'image/jpeg';
  } else {
    buf = readFileSync(src);
    if (/\.jpe?g$/i.test(src)) mime = 'image/jpeg';
  }
  return { inlineData: { mimeType: mime, data: buf.toString('base64') } };
}

export async function gen(opts) {
  for (let t = 0; ; t++) {
    try { return await gen1(opts); }
    catch (e) { if (!/^429/.test(e.message) || t >= 5) throw e; await new Promise((r) => setTimeout(r, 20000 * (t + 1))); }
  }
}

async function gen1({ model = 'gemini-2.5-flash-image', prompt, images = [], out, aspectRatio = '9:16' }) {
  const parts = [...(await Promise.all(images.map(imagePart))), { text: prompt }];
  const t = Date.now();
  // gemini-3 계열(3.1 flash image, 3 pro image)은 global 엔드포인트에만 있다
  const loc = /^gemini-3/.test(model) ? 'global' : 'us-central1', host = loc === 'global' ? 'aiplatform.googleapis.com' : `${loc}-aiplatform.googleapis.com`;
  const url = `https://${host}/v1/projects/${PROJECT}/locations/${loc}/publishers/google/models/${model}:generateContent`;
  const r = await fetch(url, {
    method: 'POST',
    headers: { authorization: `Bearer ${getToken()}`, 'x-goog-user-project': PROJECT, 'content-type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio } },
    }),
  });
  const j = await r.json();
  const sec = ((Date.now() - t) / 1000).toFixed(1);
  if (!r.ok) throw new Error(`${r.status} ${j.error?.status} ${j.error?.message?.slice(0, 300)}`);
  const img = j.candidates?.[0]?.content?.parts?.find((p) => p.inlineData);
  if (!img) throw new Error('이미지 없음: ' + JSON.stringify(j.candidates?.[0]?.finishReason) + ' ' + JSON.stringify(j.promptFeedback || ''));
  writeFileSync(out, Buffer.from(img.inlineData.data, 'base64'));
  const usage = j.usageMetadata || {};
  appendFileSync('log.tsv', [new Date().toISOString(), model, out, sec, usage.promptTokenCount, usage.candidatesTokenCount].join('\t') + '\n');
  console.log(`${out}  ${sec}s  in=${usage.promptTokenCount} out=${usage.candidatesTokenCount}`);
  return { sec: Number(sec), usage };
}
