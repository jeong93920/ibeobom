// 피팅룸 그림 보관 (서버 전용). 비공개 버킷 fitting 에 둔다.
//   {user_id}/{마네킹 버전}/mannequin.png      확정한 내 마네킹 그림
//   {user_id}/{마네킹 버전}/{장바구니 id}-{사이즈}.png  그 마네킹에 입힌 옷 (투명 그림)
//   log/{날짜}/...                              Gemini를 부른 기록 (하루 상한 세기용, 사용자 정보 없음)
// 마네킹을 다시 확정하면 버전이 바뀌어서 예전 옷 그림은 쓰지 않는다.
import { createAdminClient } from '@/lib/supabase/admin';

export const FITTING_BUCKET = 'fitting';
/** 사이트 전체가 하루에 부르는 횟수. 한 장에 약 55원이라 100장이면 하루 최대 약 5,500원 */
export const DAILY_LIMIT = 100;
const LINK_SECONDS = 60 * 60;

let ready = false;
export async function bucket() {
  const admin = createAdminClient();
  if (!ready) {
    const { error } = await admin.storage.getBucket(FITTING_BUCKET);
    if (error) {
      const made = await admin.storage.createBucket(FITTING_BUCKET, { public: false });
      if (made.error && !/exist/i.test(made.error.message)) throw made.error;
    }
    ready = true;
  }
  return admin.storage.from(FITTING_BUCKET);
}

/** 사이즈 이름에 한글·공백이 있어도 파일 이름에 쓸 수 있게 */
export const sizeKey = (size: string) => Buffer.from(size.trim().toUpperCase(), 'utf8').toString('hex').slice(0, 40);
export const layerName = (cartItemId: string, size: string) => `${cartItemId}-${sizeKey(size)}.png`;

/** 버전 이름은 서버가 만든 값만 받는다 */
export const isVersion = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9]{4,20}$/.test(v);

export function fromDataUrl(dataUrl: unknown, maxBytes = 3_000_000): Buffer | null {
  if (typeof dataUrl !== 'string') return null;
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) return null;
  const buf = Buffer.from(m[1], 'base64');
  // PNG 시작 표시 확인
  if (buf.length > maxBytes || buf.length < 8 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return buf;
}

export async function signed(paths: string[]): Promise<Map<string, string>> {
  const links = new Map<string, string>();
  if (!paths.length) return links;
  const { data, error } = await (await bucket()).createSignedUrls(paths, LINK_SECONDS);
  if (error) throw error;
  for (const { path, signedUrl } of data) if (path && signedUrl) links.set(path, signedUrl);
  return links;
}

/** 한국 날짜 (하루 상한은 한국 시간 자정에 다시 센다) */
export const today = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

/** 오늘 Gemini를 부른 횟수. 상한 안이면 기록을 하나 남기고 그 이름을, 넘었으면 null */
export async function takeRenderSlot(): Promise<string | null> {
  const b = await bucket();
  const folder = `log/${today()}`;
  const { data, error } = await b.list(folder, { limit: 1000 });
  if (error) throw error;
  if ((data ?? []).length >= DAILY_LIMIT) return null;
  const name = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.txt`;
  const up = await b.upload(name, new Blob(['1']), { contentType: 'text/plain' });
  if (up.error) throw up.error;
  // 여러 요청이 같이 들어오면 모두 '아직 남았다'고 읽을 수 있어서, 기록을 남긴 뒤 내 순서를 한 번 더 확인한다
  const again = await b.list(folder, { limit: 1000, sortBy: { column: 'name', order: 'asc' } });
  if (again.error) throw again.error;
  if ((again.data ?? []).findIndex((f) => name.endsWith(`/${f.name}`)) >= DAILY_LIMIT) {
    await b.remove([name]);
    return null;
  }
  return name;
}

/** 그림을 못 받았으면(구글 쪽이 바빠서 거절) 그 기록은 빼서 상한에 세지 않는다 */
export async function returnRenderSlot(name: string) {
  await (await bucket()).remove([name]);
}

/** 옷 하나를 입힌 그림을 모두 지운다 (내 옷장에서 올린 사진을 지울 때) */
export async function removeItemLayers(userId: string, itemId: string) {
  const b = await bucket();
  const { data, error } = await b.list(userId, { limit: 1000 });
  if (error) throw error;
  for (const entry of data ?? []) {
    if (entry.id !== null) continue; // 폴더(버전)만
    const dir = `${userId}/${entry.name}`;
    const files = await b.list(dir, { limit: 1000, search: itemId });
    if (files.error) throw files.error;
    const paths = (files.data ?? []).filter((f) => f.name.startsWith(`${itemId}-`)).map((f) => `${dir}/${f.name}`);
    if (!paths.length) continue;
    const rm = await b.remove(paths);
    if (rm.error) throw rm.error;
  }
}

/** 한 사용자 폴더(하위 버전 폴더 포함)를 모두 지운다 */
export async function removeUserFolder(userId: string, keepVersion?: string) {
  const b = await bucket();
  const { data, error } = await b.list(userId, { limit: 1000 });
  if (error) throw error;
  for (const entry of data ?? []) {
    if (entry.id !== null || entry.name === keepVersion) continue; // 폴더(버전)만
    const dir = `${userId}/${entry.name}`;
    for (let i = 0; i < 20; i++) {
      const files = await b.list(dir, { limit: 1000 });
      if (files.error) throw files.error;
      if (!files.data?.length) break;
      const rm = await b.remove(files.data.map((f) => `${dir}/${f.name}`));
      if (rm.error) throw rm.error;
    }
  }
}
