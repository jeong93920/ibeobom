'use client';

import { useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { afterLoginCookie } from '@/lib/auth/after-login';
import { createClient } from '@/lib/supabase/client';

export default function HomePage() {
  const supabase = useMemo(() => createClient(), []);
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUser(data.user));
  }, [supabase]);

  const handleGoogleLogin = async () => {
    // /?next=... 로 왔으면 로그인한 뒤 그 화면으로 돌아간다 (/auth/callback)
    const next = new URLSearchParams(window.location.search).get('next');
    document.cookie = afterLoginCookie(next, window.location.protocol === 'https:');
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setUser(null);
  };

  return (
    <main className="flex min-h-[calc(100svh-var(--site-nav-height))] flex-col items-center justify-center gap-4 p-6">
      <h1 className="text-2xl font-bold">입어봄</h1>
      {user ? (
        <div className="flex flex-col items-center gap-3">
          <p className="text-sm text-gray-700">{user.email} 로그인됨</p>
          <button
            onClick={handleLogout}
            className="rounded bg-gray-800 px-4 py-2 text-sm text-white"
          >
            로그아웃
          </button>
        </div>
      ) : (
        <button
          onClick={handleGoogleLogin}
          className="rounded bg-black px-5 py-2.5 text-sm font-medium text-white"
        >
          Google로 로그인
        </button>
      )}
    </main>
  );
}