import { createAdminClient } from '@/lib/supabase/admin';
import type { ImportFailure } from '../../../server/parser/failures.ts';

// 담기 실패를 import_failures에 남긴다 (#27). 사용자는 이 표를 못 읽고 서버 키로만 쓴다.
// 기록이 안 돼도 담기는 그대로 진행해야 하므로 오류를 밖으로 던지지 않는다.
export async function recordImportFailures(userId: string | null, failures: ImportFailure[]): Promise<void> {
  if (!failures.length) return;
  try {
    const { error } = await createAdminClient()
      .from('import_failures')
      .insert(failures.map((f) => ({ ...f, user_id: userId })));
    if (error) console.warn('[import] 실패 기록 저장 안 됨', error.message);
  } catch (e) {
    console.warn('[import] 실패 기록 저장 안 됨', e instanceof Error ? e.message : e);
  }
}
