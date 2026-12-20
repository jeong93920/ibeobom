// 로그인 정보를 내 컴퓨터의 파일 하나에 둔다. 본인만 읽을 수 있는 권한(600)으로 만든다.
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { SESSION_FILE, supabaseConfig } from './config.ts';

export function fileStorage(file: string) {
  const read = (): Record<string, string> => {
    if (!existsSync(file)) return {};
    try {
      return JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>;
    } catch {
      return {};
    }
  };
  const write = (data: Record<string, string>) => {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    // 쓰다가 꺼져도 파일이 깨지지 않게 옆에 쓰고 이름을 바꾼다
    const temp = `${file}.${process.pid}.tmp`;
    writeFileSync(temp, JSON.stringify(data), { mode: 0o600 });
    chmodSync(temp, 0o600);
    renameSync(temp, file);
  };
  return {
    getItem: (key: string) => read()[key] ?? null,
    setItem: (key: string, value: string) => write({ ...read(), [key]: value }),
    removeItem: (key: string) => {
      const { [key]: _removed, ...rest } = read();
      write(rest);
    },
  };
}

export function createDb() {
  const { url, anonKey } = supabaseConfig();
  return createClient(url, anonKey, {
    auth: {
      flowType: 'pkce',
      storage: fileStorage(SESSION_FILE),
      persistSession: true,
      // 필요할 때(요청 직전)만 갱신한다
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
