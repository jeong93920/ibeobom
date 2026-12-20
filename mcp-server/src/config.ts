// 설정값. 웹사이트와 같은 공개 값을 쓰므로 web/.env.local이 있으면 거기서 읽는다.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const envFile = fileURLToPath(new URL('../../web/.env.local', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

export const SITE_URL = process.env.IBEOBOM_SITE_URL ?? 'https://ibeobom.vercel.app';
export const SESSION_FILE =
  process.env.IBEOBOM_SESSION_FILE ?? join(homedir(), '.ibeobom', 'session.json');

export function supabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error(
      'NEXT_PUBLIC_SUPABASE_URL과 NEXT_PUBLIC_SUPABASE_ANON_KEY가 필요해요. web/.env.local을 채워 주세요.',
    );
  }
  return { url, anonKey };
}
