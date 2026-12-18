'use client';

import { type FormEvent, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import { HeroMannequins } from '@/components/home/HeroMannequins';
import { Icon, type IconName } from '@/components/ui/Icon';
import { afterLoginCookie } from '@/lib/auth/after-login';
import { createClient } from '@/lib/supabase/client';

const EXTENSION_GUIDE = 'https://github.com/jeong93920/ibeobom/blob/main/docs/extension.md';

const STEPS: { no: string; tag: string; title: string; body: string; href: string; cta: string; icon: IconName }[] = [
  {
    no: '01',
    tag: '담기',
    title: '보던 쇼핑몰에서 바로 담기',
    body: '무신사·29CM 상품 페이지의 "피팅룸에 담기" 버튼이나 링크 붙여넣기로 실측표까지 가져와요.',
    href: '/add',
    cta: '링크로 담기',
    icon: 'bag',
  },
  {
    no: '02',
    tag: '입어보기',
    title: '내 체형 마네킹에 실측대로',
    body: '키·몸무게·체형으로 만든 마네킹에 장바구니 옷과 내 옷장 옷을 함께 입혀 봐요.',
    href: '/fitting-room',
    cta: '피팅룸 가기',
    icon: 'hanger',
  },
  {
    no: '03',
    tag: '비교',
    title: 'M과 L을 나란히',
    body: '같은 코디를 사이즈만 바꿔 나란히 놓고, 마음에 드는 조합은 저장해 둬요.',
    href: '/compare',
    cta: '코디 비교하기',
    icon: 'grid',
  },
];

export default function HomePage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [link, setLink] = useState('');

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

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    const url = link.trim();
    router.push(url ? `/add?url=${encodeURIComponent(url)}` : '/add');
  };

  return (
    <main className="mx-auto w-full max-w-6xl px-3 pt-4 sm:px-6">
      <section className="relative h-[420px] overflow-hidden rounded-[28px] bg-[#D6D6D6] sm:h-[540px]">
        <HeroMannequins />
        <p
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-[11%] select-none text-center text-[26vw] sm:bottom-[2%] font-bold leading-[0.8] tracking-[-0.06em] text-white sm:text-[200px] lg:text-[250px]"
        >
          Fitting
        </p>
      </section>

      <section className="relative z-20 mx-2 -mt-10 flex flex-col gap-4 rounded-2xl bg-white px-5 py-5 shadow-[0_8px_30px_rgba(0,0,0,0.06)] sm:mx-8 md:flex-row md:items-center md:justify-between md:px-7">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111111] sm:text-[28px]">사기 전에 입어보세요</h1>
          <p className="mt-1 text-sm text-[#777777]">장바구니 옷을 내 체형 마네킹에 실제 치수대로</p>
        </div>
        {user ? (
          <form onSubmit={handleAdd} className="flex w-full items-center gap-2 rounded-full border border-[#E5E5E5] bg-white py-1.5 pl-4 pr-1.5 md:w-[420px]">
            <Icon name="link" size={16} className="shrink-0 text-[#999999]" />
            <input
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="무신사·29CM 상품 링크 붙여넣기"
              aria-label="상품 링크"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#AAAAAA]"
            />
            <button type="submit" className="h-9 shrink-0 rounded-full bg-[#111111] px-5 text-sm font-semibold text-white hover:bg-[#333333]">
              담기
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={handleGoogleLogin}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#111111] px-6 text-sm font-semibold text-white hover:bg-[#333333]"
          >
            Google로 시작하기
            <Icon name="arrowRight" size={16} />
          </button>
        )}
      </section>

      <section className="mt-16 px-1 sm:px-2">
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-2xl font-bold tracking-tight text-[#111111] sm:text-[28px]">이렇게 입어봐요</h2>
          <Link href="/cart" className="hidden items-center gap-1 text-sm font-medium text-[#111111] sm:inline-flex">
            내 장바구니 <Icon name="arrowRight" size={16} />
          </Link>
        </div>
        <div className="mt-6 grid gap-5 md:grid-cols-3">
          {STEPS.map((step) => (
            <article key={step.no} className="flex flex-col">
              <div className="relative flex aspect-[16/8] items-center md:aspect-[16/10] justify-center rounded-[20px] bg-[#F2F2F2]">
                <span className="absolute right-3 top-3 rounded-full bg-white px-3 py-1 text-[11px] font-medium text-[#111111]">
                  {step.tag}
                </span>
                <span className="absolute left-4 top-3 text-sm font-semibold text-[#BBBBBB]">{step.no}</span>
                <span className="inline-flex h-20 w-20 items-center justify-center rounded-full bg-white text-[#111111]">
                  <Icon name={step.icon} size={34} strokeWidth={1.3} />
                </span>
              </div>
              <h3 className="mt-4 text-base font-semibold text-[#111111]">{step.title}</h3>
              <p className="mt-1 flex-1 text-sm leading-6 text-[#777777]">{step.body}</p>
              <Link
                href={step.href}
                className="mt-4 inline-flex h-10 items-center justify-center rounded-full bg-[#111111] text-sm font-semibold text-white hover:bg-[#333333]"
              >
                {step.cta}
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-16 flex flex-col gap-6 rounded-[20px] bg-[#1A1A1A] px-6 py-9 text-white sm:px-10 md:flex-row md:items-end md:justify-between">
        <h2 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
          보던 쇼핑몰에서
          <br />
          바로 담아 오세요
        </h2>
        <div className="max-w-sm">
          <p className="text-sm font-semibold">입어봄 크롬 확장 프로그램</p>
          <p className="mt-2 text-sm leading-6 text-[#AAAAAA]">
            설치하면 무신사·29CM 상품 페이지와 장바구니에 담기 버튼이 생겨요. 쇼핑몰 장바구니를 한 번에 가져올 수도 있어요.
          </p>
          <a
            href={EXTENSION_GUIDE}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-[#111111] hover:bg-[#EEEEEE]"
          >
            설치 방법 보기 <Icon name="arrowUpRight" size={16} />
          </a>
        </div>
      </section>

      {user && (
        <p className="mt-8 text-center text-xs text-[#999999]">
          {user.email} 로그인됨 ·{' '}
          <button type="button" onClick={handleLogout} className="underline underline-offset-2 hover:text-[#111111]">
            로그아웃
          </button>
        </p>
      )}
    </main>
  );
}
