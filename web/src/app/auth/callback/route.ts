import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { AFTER_LOGIN_COOKIE, afterLoginPath } from '@/lib/auth/after-login';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const cookieStore = await cookies();
      const next = afterLoginPath(cookieStore.get(AFTER_LOGIN_COOKIE)?.value);
      cookieStore.delete(AFTER_LOGIN_COOKIE);
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/?error=auth_failed`);
}