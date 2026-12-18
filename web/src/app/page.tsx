'use client';

import { type FormEvent, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Logo } from '@/components/ui/Logo';
import { MALL_LABEL } from '@/components/ui/ProductCard';
import { afterLoginCookie } from '@/lib/auth/after-login';
import { createClient } from '@/lib/supabase/client';


// AI 피팅용 마네킹 그림 (가장자리를 흐리게 지운다)
const FADE = {
  maskImage:
    'linear-gradient(to right, transparent 12%, #000 30%, #000 70%, transparent 88%), linear-gradient(to bottom, transparent, #000 6%)',
  maskComposite: 'intersect',
  WebkitMaskComposite: 'source-in',
} as const;

function Look({ body, layers, className }: { body: string; layers: string[]; className?: string }) {
  return (
    <div className={`relative aspect-[600/1324] ${className ?? ''}`} style={FADE}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/ai-fitting/${body}/mannequin.webp`} alt="" className="absolute inset-0 h-full w-full" />
      {layers.map((layer) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={layer} src={`/ai-fitting/${body}/${layer}.webp`} alt="" className="absolute inset-0 h-full w-full" />
      ))}
    </div>
  );
}

const STEPS = [
  { no: '01', title: '담기', text: '무신사·29CM에서 버튼 한 번', href: '/add', img: '/ai-fitting/thumb-sweat.webp' },
  { no: '02', title: '입어보기', text: '내 체형 마네킹에 실측대로', href: '/fitting-room', img: '/ai-fitting/thumb-tee.webp' },
  { no: '03', title: '비교', text: '사이즈·코디를 나란히', href: '/compare', img: '/ai-fitting/thumb-jean.webp' },
];

const FEATURES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'tag', title: '실측 비교', text: '쇼핑몰 실측표 그대로' },
  { icon: 'user', title: '내 체형 마네킹', text: '키·몸무게·체형 반영' },
  { icon: 'bag', title: '두 쇼핑몰 한곳에', text: '무신사 · 29CM' },
  { icon: 'extension', title: '바로 담기', text: '크롬 확장 프로그램' },
];

// 로그인 전에는 AI 피팅에서 입혀 볼 수 있는 옷을 보여 준다
const SAMPLES = [
  { img: '/ai-fitting/thumb-sweat.webp', name: '스웨트셔츠', meta: 'S ~ 3XL' },
  { img: '/ai-fitting/thumb-tee.webp', name: '반팔 티셔츠', meta: 'S ~ XL' },
  { img: '/ai-fitting/thumb-jean.webp', name: '데님 팬츠', meta: '26 ~ 40' },
  { img: '/ai-fitting/thumb-sweatp.webp', name: '스웨트 팬츠', meta: 'S ~ XL' },
];

interface CartPick {
  id: string;
  selected_size: string;
  product: { name: string; brand: string; shop: 'musinsa' | '29cm'; images: string[]; cutout_image_path: string | null };
}

export default function HomePage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [link, setLink] = useState('');
  const [picks, setPicks] = useState<CartPick[]>([]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user);
      if (!data.user) return;
      // 로그인했으면 장바구니 앞쪽 옷 4벌을 보여 준다
      fetch('/api/cart', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((body: { items: CartPick[] } | null) => setPicks(body?.items.slice(0, 4) ?? []))
        .catch(() => setPicks([]));
    });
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

  const label = 'text-[11px] font-semibold uppercase leading-6 tracking-[0.32em]';

  return (
    <main className="bg-[#F3F5F8] text-[#0F1217]">
      {/* 첫 화면: 검은 바탕에 줄자 로고 */}
      <section className="relative h-[520px] overflow-hidden bg-[#0F1217] text-white sm:h-[640px]">
        <p className={`absolute left-6 top-10 z-20 sm:left-14 sm:top-14 ${label} text-white`}>
          Try it
          <br />
          before
          <br />
          you buy.
          <span className="mt-2 block h-px w-8 bg-white" />
        </p>

        <h1 className="sr-only">입어봄: 사기 전에 내 체형 마네킹에 입어보세요</h1>
        <div aria-hidden="true" className="absolute inset-x-0 top-[36%] flex justify-center sm:top-[20%]">
          <Logo variant="fit" className="text-[21vw] lg:text-[250px]" />
        </div>

        {/* 화면 끝까지 이어지는 줄자 눈금 */}
        <svg
          aria-hidden="true"
          className="absolute inset-x-0 bottom-[26%] hidden h-16 w-full text-white/30 sm:block"
          preserveAspectRatio="none"
          viewBox="0 0 200 16"
          stroke="currentColor"
        >
          <line x1="0" x2="200" y1="1" y2="1" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          {Array.from({ length: 201 }, (_, i) => (
            <line key={i} x1={i} x2={i} y1={1} y2={i % 10 === 0 ? 14 : i % 5 === 0 ? 9 : 5} strokeWidth="1" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>

        <div className="absolute bottom-10 left-6 z-20 flex items-center gap-6 sm:left-14">
          {user ? (
            <Link href="/fitting-room" className="flex h-11 items-center bg-white px-6 text-xs font-semibold tracking-[0.1em] text-[#0F1217] hover:bg-[#D9DEE4]">
              입어보기 시작
            </Link>
          ) : (
            <button
              type="button"
              onClick={handleGoogleLogin}
              className="flex h-11 items-center bg-white px-6 text-xs font-semibold tracking-[0.1em] text-[#0F1217] hover:bg-[#D9DEE4]"
            >
              Google로 시작하기
            </button>
          )}
          <Link href="/add" className="hidden border-b border-white pb-0.5 text-xs font-semibold tracking-[0.1em] sm:block">
            링크로 담기
          </Link>
        </div>

        <p className={`absolute bottom-10 right-6 z-20 hidden text-right sm:block sm:right-14 ${label} text-white`}>
          Measured
          <br />
          to fit
          <br />
          2026
          <span className="ml-auto mt-2 block h-px w-8 bg-white" />
        </p>
      </section>

      {/* 로그인했으면 링크 붙여넣기 */}
      {user && (
        <form onSubmit={handleAdd} className="flex items-center gap-3 border-b border-black/5 bg-white px-6 py-4 sm:px-14">
          <Icon name="link" size={16} className="shrink-0 text-[#939BA6]" />
          <input
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="무신사·29CM 상품 링크를 붙여 넣으면 바로 담아요"
            aria-label="상품 링크"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#A6ADB7]"
          />
          <button type="submit" className="h-10 shrink-0 bg-[#0F1217] px-6 text-xs font-semibold tracking-[0.1em] text-white hover:bg-[#2D333C]">
            담기
          </button>
        </form>
      )}

      {/* 3단계 검은 띠 */}
      <section className="border-t border-white/10 bg-[#0F1217] px-6 py-10 text-white sm:px-14">
        <div className="mx-auto grid max-w-6xl gap-8 sm:grid-cols-3">
          {STEPS.map((s) => (
            <Link key={s.no} href={s.href} className="group flex items-center gap-5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.img} alt="" className="h-24 w-20 shrink-0 bg-[#F4F6F9] object-contain p-2" />
              <div>
                <p className="text-[10px] tracking-[0.3em] text-white/50">{s.no}</p>
                <p className="mt-1 text-lg font-semibold tracking-[0.06em]">{s.title}</p>
                <p className="mt-1 text-xs text-white/70">{s.text}</p>
                <p className="mt-3 inline-flex items-center gap-1 border-b border-white pb-0.5 text-[11px] font-semibold tracking-[0.1em] group-hover:opacity-70">
                  바로 가기 <Icon name="arrowRight" size={12} />
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* AI 피팅 큰 칸 */}
      <section className="relative grid overflow-hidden bg-[linear-gradient(to_bottom,#D2D7DD,#C8C8C8_55%,#E0E5EA)] sm:h-[520px] sm:grid-cols-2">
        <div className="z-10 flex flex-col justify-center px-6 py-14 sm:px-14">
          <p className={label}>AI Fitting</p>
          <h2 className="mt-5 font-[family-name:var(--font-logo)] text-6xl font-black uppercase leading-[0.92] tracking-[-0.04em] sm:text-7xl">
            My body
            <br />
            My size
          </h2>
          <p className="mt-6 max-w-xs text-sm leading-6">내 체형과 가장 가까운 마네킹에 S부터 XL까지 바꿔 입혀 보세요.</p>
          <Link href="/ai-fitting" className="mt-8 flex h-11 w-fit items-center bg-[#0F1217] px-6 text-xs font-semibold tracking-[0.1em] text-white hover:bg-[#2D333C]">
            AI 피팅 해보기
          </Link>
        </div>
        <div className="flex h-[420px] items-end justify-center sm:h-full">
          <Look body="f160-52" layers={['sweatp-S', 'sweat-S']} className="-mr-[8%] h-full" />
          <Look body="m175-70" layers={['jean-32', 'tee-M']} className="h-full" />
        </div>
      </section>

      {/* 장점 4개 */}
      <section className="border-b border-black/5 bg-[#E8ECF0] px-6 py-10 sm:px-14">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-8 md:grid-cols-4">
          {FEATURES.map((f) => (
            <div key={f.title} className="flex items-center gap-4">
              <Icon name={f.icon} size={28} strokeWidth={1.4} />
              <div>
                <p className="text-xs font-semibold tracking-[0.04em]">{f.title}</p>
                <p className="mt-0.5 text-xs text-[#5E6773]">{f.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 내 장바구니 (로그인 전에는 입혀 볼 수 있는 옷) */}
      <section className="px-6 py-14 sm:px-14">
        <div className="mx-auto max-w-6xl">
          <div className="mb-8 flex items-end justify-between">
            <h2 className="text-2xl font-black tracking-[-0.02em]">{picks.length > 0 ? '내 장바구니' : '이런 옷을 입혀 봐요'}</h2>
            <Link href={picks.length > 0 ? '/cart' : '/ai-fitting'} className="border-b border-[#0F1217] pb-0.5 text-[11px] font-semibold tracking-[0.1em]">
              전체 보기
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {picks.length > 0
              ? picks.map((p) => (
                  <Link key={p.id} href={`/fitting-room?items=${encodeURIComponent(p.id)}`} className="group block">
                    <div className="relative aspect-[4/5] overflow-hidden bg-[#E3E7EC]">
                      {(p.product.cutout_image_path ?? p.product.images[0]) && (
                        // 쇼핑몰 이미지라 next/image 최적화를 거치지 않는다
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.product.cutout_image_path ?? p.product.images[0]}
                          alt=""
                          className="h-full w-full object-cover mix-blend-multiply transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      )}
                      <span className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white">
                        <Icon name="hanger" size={15} />
                      </span>
                    </div>
                    <p className="mt-3 line-clamp-1 text-sm font-medium">{p.product.name}</p>
                    <p className="mt-0.5 text-xs text-[#6E7783]">
                      {p.product.brand} · {MALL_LABEL[p.product.shop]} · {p.selected_size}
                    </p>
                  </Link>
                ))
              : SAMPLES.map((p) => (
                  <Link key={p.name} href="/ai-fitting" className="group block">
                    <div className="relative aspect-[4/5] bg-[#E3E7EC]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.img} alt="" className="h-full w-full object-contain p-8 mix-blend-multiply transition-transform duration-300 group-hover:scale-[1.03]" />
                      <span className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white">
                        <Icon name="hanger" size={15} />
                      </span>
                    </div>
                    <p className="mt-3 text-sm font-medium">{p.name}</p>
                    <p className="mt-0.5 text-xs text-[#6E7783]">{p.meta}</p>
                  </Link>
                ))}
          </div>

          {user && (
            <p className="mt-12 text-center text-xs text-[#939BA6]">
              {user.email} 로그인됨 ·{' '}
              <button type="button" onClick={handleLogout} className="underline underline-offset-2 hover:text-[#0F1217]">
                로그아웃
              </button>
            </p>
          )}
        </div>
      </section>
    </main>
  );
}
