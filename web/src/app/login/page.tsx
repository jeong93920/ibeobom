'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { afterLoginCookie } from '@/lib/auth/after-login';
import { createClient } from '@/lib/supabase/client';
import { safeBack } from '../../../../shared/safe-back';

/** 로그인 화면. /login?next=... 로 왔으면 로그인한 뒤 그 화면으로 돌아간다 (/auth/callback) */
export default function LoginPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    supabase.auth.getUser().then(({ data }) => {
      // 이미 로그인했으면 이 화면을 거치지 않는다
      if (data.user) router.replace(safeBack(params.get('next') ?? undefined));
      else if (params.get('error') === 'auth_failed') setMessage('로그인하지 못했어요. 다시 시도해 주세요.');
    });
    // Google 화면에서 뒤로 가기로 돌아오면 버튼을 다시 누를 수 있게 한다
    const onShow = () => setBusy(false);
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, [supabase, router]);

  async function login() {
    setBusy(true);
    setMessage('');
    const next = new URLSearchParams(window.location.search).get('next');
    document.cookie = afterLoginCookie(next, window.location.protocol === 'https:');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setBusy(false);
      setMessage('로그인 화면을 열지 못했어요. 다시 시도해 주세요.');
    }
  }

  return (
    <main className="grid bg-white text-[#0F1217] md:min-h-[calc(100svh-var(--site-nav-height,0px))] md:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-[#F3F5F8] md:block">
        <p className="absolute left-14 top-14 text-[11px] font-semibold uppercase leading-6 tracking-[0.32em]">
          Try it
          <br />
          before
          <br />
          you buy.
        </p>
        <p
          aria-hidden="true"
          className="absolute inset-x-0 top-1/2 -translate-y-1/2 select-none text-center font-[family-name:var(--font-logo)] text-[min(11vw,180px)] font-black leading-none tracking-[-0.07em]"
        >
          <span className="-mr-[0.07em] bg-clip-text pr-[0.07em] text-transparent" style={{ backgroundImage: 'url(/home/knit.webp)', backgroundSize: '264px 240px' }}>
            ibeo
          </span>
          <span className="-mr-[0.07em] bg-clip-text pr-[0.07em] text-transparent" style={{ backgroundImage: 'url(/home/denim.webp)', backgroundSize: '120px 680px' }}>
            bom
          </span>
        </p>
      </div>

      <section className="mx-auto flex w-full max-w-sm flex-col justify-center px-6 py-20">
        <p aria-hidden="true" className="text-[64px] font-black leading-none tracking-[-0.05em]">LOGIN</p>
        <h1 className="mt-3 text-base font-semibold">로그인</h1>
        <p className="mt-6 text-sm leading-6 text-[#5E6773]">담은 옷과 내 마네킹을 저장하고, 다른 기기에서도 이어서 볼 수 있어요.</p>
        {message && (
          <p role="alert" className="mt-6 text-sm font-semibold text-[#DC2626]">
            {message}
          </p>
        )}
        <button
          type="button"
          onClick={login}
          disabled={busy}
          className="mt-6 flex h-12 items-center justify-center bg-[#0F1217] text-sm font-semibold text-white hover:bg-[#2D333C] disabled:opacity-60"
        >
          {busy ? 'Google로 이동하는 중…' : 'Google로 로그인'}
        </button>
        <p className="mt-4 text-xs leading-5 text-[#5E6773]">처음이어도 따로 가입할 필요 없이 Google 계정으로 바로 시작해요.</p>
        <Link href="/" className="mt-10 w-fit border-b border-[#0F1217] pb-0.5 text-xs font-semibold">
          첫 화면으로
        </Link>
      </section>
    </main>
  );
}
