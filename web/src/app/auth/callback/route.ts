import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { AFTER_LOGIN_COOKIE, afterLoginPath } from '@/lib/auth/after-login';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const cookieStore = await cookies();
  const next = afterLoginPath(cookieStore.get(AFTER_LOGIN_COOKIE)?.value);

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      cookieStore.delete(AFTER_LOGIN_COOKIE);
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  // 취소했거나 실패하면 로그인 화면으로. 다시 로그인해도 보던 화면으로 돌아가게 주소를 같이 넘긴다
  return NextResponse.redirect(`${origin}/login?error=auth_failed&next=${encodeURIComponent(next)}`);
}
