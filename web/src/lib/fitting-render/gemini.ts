import { imageType } from './image-type';

// Gemini 이미지 모델 부르기 (서버 전용).
// 기본 모델 gemini-2.5-flash-image: 9:16로 부르면 768x1344로 돌려준다(AI 마네킹 그림과 같은 크기). 장당 약 55원.
const MODEL = 'gemini-2.5-flash-image';

// 상품 사진은 쇼핑몰 이미지 서버에서만 받는다 (다른 주소를 넣어 서버가 아무 곳이나 부르지 않게)
const IMAGE_HOSTS = /(^|\.)(msscdn\.net|musinsa\.com|29cm\.co\.kr)$/i;

export class RenderError extends Error {
  constructor(message: string, readonly status = 502) {
    super(message);
  }
}

export function allowedImage(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && IMAGE_HOSTS.test(u.hostname);
  } catch {
    return false;
  }
}

/** 쇼핑몰 사진 주소, 또는 내 옷장에 올린 사진 파일 */
export type ProductImage = string | Buffer;

async function productPart(image: ProductImage) {
  if (typeof image !== 'string') {
    const type = imageType(image, null);
    if (!type) throw new RenderError('옷 사진을 읽지 못했어요.', 400);
    return { inlineData: { mimeType: type, data: image.toString('base64') } };
  }
  const url = image;
  if (!allowedImage(url)) throw new RenderError('이 상품 사진은 쓸 수 없어요.', 400);
  const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new RenderError('상품 사진을 받지 못했어요.', 400);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > 8_000_000) throw new RenderError('상품 사진이 너무 커요.', 400);
  const mime = imageType(buf, res.headers.get('content-type'));
  if (!mime) throw new RenderError('상품 사진을 받지 못했어요.', 400);
  return { inlineData: { mimeType: mime, data: buf.toString('base64') } };
}

// 어디로 부를지: GCP_PROJECT가 있으면 Vertex AI(구글 클라우드 크레딧), 없으면 AI Studio 키(GEMINI_API_KEY).
// Vertex 인증: 배포 서버는 Vercel OIDC로 렌더 계정 토큰을 빌린다(조직 정책상 키 파일을 만들 수 없다). 서비스 계정 JSON(GCP_SA_JSON)도 받는다.
// 개발 중에는 서비스 계정이 없으면 이 컴퓨터의 gcloud 로그인 토큰을 쓴다.
let cached: { token: string; until: number } | null = null;

let oidcToken: string | null = null;
/** 요청 헤더로 온 Vercel OIDC 토큰 (Vercel이 함수 요청마다 x-vercel-oidc-token으로 넣어 준다) */
export function setOidcToken(token: string | null) {
  oidcToken = token;
}

async function vertexToken(): Promise<string> {
  if (cached && cached.until > Date.now()) return cached.token;
  // Vercel 배포 서버: Vercel이 주는 신분증(OIDC 토큰)을 구글 STS에서 바꾸고, 렌더 계정 토큰을 빌린다 (저장된 키 없음)
  const number = process.env.GCP_PROJECT_NUMBER, email = process.env.GCP_SA_EMAIL;
  const oidc = oidcToken ?? process.env.VERCEL_OIDC_TOKEN;
  if (number && email && oidc) {
    const sts = await fetch('https://sts.googleapis.com/v1/token', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        grantType: 'urn:ietf:params:oauth:grant-type:token-exchange',
        audience: `//iam.googleapis.com/projects/${number}/locations/global/workloadIdentityPools/vercel/providers/vercel`,
        scope: 'https://www.googleapis.com/auth/cloud-platform',
        requestedTokenType: 'urn:ietf:params:oauth:token-type:access_token',
        subjectToken: oidc,
        subjectTokenType: 'urn:ietf:params:oauth:token-type:jwt',
      }),
    });
    const fed = (await sts.json().catch(() => null)) as { access_token?: string } | null;
    if (!sts.ok || !fed?.access_token) {
      console.error('[fitting] sts', sts.status);
      throw new RenderError('AI 서버 로그인에 실패했어요.', 503);
    }
    const imp = await fetch(`https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${encodeURIComponent(email)}:generateAccessToken`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${fed.access_token}` },
      body: JSON.stringify({ scope: ['https://www.googleapis.com/auth/cloud-platform'], lifetime: '3600s' }),
    });
    const tok = (await imp.json().catch(() => null)) as { accessToken?: string } | null;
    if (!imp.ok || !tok?.accessToken) {
      console.error('[fitting] impersonate', imp.status);
      throw new RenderError('AI 서버 로그인에 실패했어요.', 503);
    }
    cached = { token: tok.accessToken, until: Date.now() + 50 * 60 * 1000 };
    return cached.token;
  }
  const sa = process.env.GCP_SA_JSON;
  if (sa) {
    const { client_email: email, private_key: key } = JSON.parse(sa) as { client_email: string; private_key: string };
    const now = Math.floor(Date.now() / 1000);
    const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const head = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: email, scope: 'https://www.googleapis.com/auth/cloud-platform', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
    const { createSign } = await import('node:crypto');
    const sig = createSign('RSA-SHA256').update(head).sign(key).toString('base64url');
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${sig}` }),
    });
    const json = (await res.json().catch(() => null)) as { access_token?: string; expires_in?: number } | null;
    if (!res.ok || !json?.access_token) throw new RenderError('AI 서버 로그인에 실패했어요.', 503);
    cached = { token: json.access_token, until: Date.now() + ((json.expires_in ?? 3600) - 300) * 1000 };
    return cached.token;
  }
  if (process.env.NODE_ENV === 'development') {
    const { execFileSync } = await import('node:child_process');
    const { homedir } = await import('node:os');
    const token = execFileSync(`${homedir()}/google-cloud-sdk/bin/gcloud`, ['auth', 'application-default', 'print-access-token'], { encoding: 'utf8' }).trim();
    cached = { token, until: Date.now() + 30 * 60 * 1000 };
    return token;
  }
  throw new RenderError('자동 입히기가 아직 켜지지 않았어요. (서버 키 없음)', 503);
}

async function endpoint(): Promise<{ url: string; headers: Record<string, string> }> {
  const project = process.env.GCP_PROJECT;
  if (project && (process.env.GCP_PROJECT_NUMBER || process.env.GCP_SA_JSON || process.env.NODE_ENV === 'development')) {
    // global 엔드포인트: 한 지역(us-central1)만 쓰면 분당 한도에 자주 걸려서(2~3장), 여러 지역에 나눠 받는 global을 쓴다
    const url = `https://aiplatform.googleapis.com/v1/projects/${encodeURIComponent(project)}/locations/global/publishers/google/models/${MODEL}:generateContent`;
    return { url, headers: { authorization: `Bearer ${await vertexToken()}`, 'x-goog-user-project': project } };
  }
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new RenderError('자동 입히기가 아직 켜지지 않았어요. (서버 키 없음)', 503);
  return { url: `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, headers: { 'x-goog-api-key': key } };
}

/** 구글이 답은 했는데 그림이 없을 때 (finishReason: NO_IMAGE) */
class NoImageError extends RenderError {}

/**
 * 구글 쪽이 바쁘다고(429) 하면 한 번만 잠깐 기다렸다 다시 부른다. 그래도 바쁘면 화면이 좀 더 기다렸다 다시 시도한다.
 * 그림 없이 답하면(보통 4초 안에 온다) 두 번까지 바로 다시 부른다. 서버 제한 시간(60초)을 넘기지 않게 25초가 지났으면 그만한다
 */
export async function renderImage(fill: Buffer, product: ProductImage, prompt: string): Promise<string> {
  const start = Date.now();
  let waited = false;
  let empty = 0;
  for (;;) {
    try {
      return await renderOnce(fill, product, prompt);
    } catch (e) {
      if (e instanceof NoImageError && empty < 2 && Date.now() - start < 25000) {
        empty++;
      } else if (e instanceof RenderError && e.status === 429 && !waited) {
        waited = true;
        await new Promise((r) => setTimeout(r, 12000));
      } else throw e;
    }
  }
}

/** 그림 2장(초록 마네킹 PNG, 상품 사진)과 지시문으로 그림 1장. PNG data URL을 돌려준다 */
async function renderOnce(fill: Buffer, product: ProductImage, prompt: string): Promise<string> {
  const target = await endpoint();
  const parts = [{ inlineData: { mimeType: 'image/png', data: fill.toString('base64') } }, await productPart(product), { text: prompt }];
  const res = await fetch(target.url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...target.headers },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '9:16' } },
    }),
    signal: AbortSignal.timeout(55000),
  });
  const json = (await res.json().catch(() => null)) as {
    candidates?: { content?: { parts?: { inlineData?: { mimeType?: string; data?: string } }[] } }[];
  } | null;
  if (!res.ok) console.error('[fitting] gemini', res.status, JSON.stringify(json).slice(0, 400));
  if (res.status === 429) throw new RenderError('지금 입히는 사람이 많아요. 잠시 뒤 다시 시도해 주세요.', 429);
  if (!res.ok || !json) throw new RenderError('옷을 입히지 못했어요. 잠시 뒤 다시 시도해 주세요.');
  const img = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
  if (!img?.data) throw new NoImageError('옷 그림을 받지 못했어요. 다시 시도해 주세요.');
  return `data:${img.mimeType || 'image/png'};base64,${img.data}`;
}
