import { createClient } from '@supabase/supabase-js';

// 서버 전용 Supabase 클라이언트 (service role 키).
// products 테이블은 로그인한 사용자가 읽기만 할 수 있어서(schema.sql RLS),
// 상품을 저장할 때는 서버에서 이 클라이언트로 쓴다.
// 이 파일은 절대 클라이언트 컴포넌트에서 가져오지 않는다.
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
