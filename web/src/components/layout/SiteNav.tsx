'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from '@/components/ui/Icon';
import { NAV_ITEMS, isActivePath } from './nav-items';

// /cart/[id]/fix 같은 동적 주소는 빌드할 때 지금 주소를 알 수 없다 (cacheComponents).
// 표시 없는 같은 메뉴를 먼저 보여 주고, 주소를 알게 되면 지금 화면을 표시한다.
export default function SiteNav() {
  return (
    <Suspense fallback={<NavBar pathname={null} />}>
      <CurrentNavBar />
    </Suspense>
  );
}

function CurrentNavBar() {
  return <NavBar pathname={usePathname()} />;
}

const QUICK_LINKS: { href: string; label: string; icon: IconName }[] = [
  { href: '/add', label: '링크로 담기', icon: 'link' },
  { href: '/cart', label: '장바구니', icon: 'bag' },
  { href: '/', label: '내 계정', icon: 'user' },
];

function NavBar({ pathname }: { pathname: string | null }) {
  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6">
      <div className="mx-auto flex w-full max-w-6xl flex-col rounded-2xl border border-[#EBEBEB] bg-white/90 shadow-[0_2px_12px_rgba(0,0,0,0.04)] backdrop-blur md:h-14 md:flex-row md:items-center">
        <div className="flex h-12 items-center justify-between px-4 md:h-full md:w-48 md:shrink-0">
          <Link href="/" className="flex items-center gap-2 text-[15px] font-bold tracking-tight text-[#111111]">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#111111] text-[13px] text-white">입</span>
            입어봄
          </Link>
          <QuickLinks pathname={pathname} className="md:hidden" />
        </div>
        <nav aria-label="주요 메뉴" className="min-w-0 flex-1 border-t border-[#F0F0F0] md:border-0">
          <ul className="flex items-center gap-1 overflow-x-auto whitespace-nowrap px-2 py-1.5 md:justify-center md:py-0">
            {NAV_ITEMS.map((item) => {
              const active = isActivePath(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={
                      active
                        ? 'inline-flex h-8 items-center rounded-full bg-[#F2F2F2] px-3.5 text-[13px] font-semibold text-[#111111]'
                        : 'inline-flex h-8 items-center rounded-full px-3.5 text-[13px] text-[#777777] hover:text-[#111111]'
                    }
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <QuickLinks pathname={pathname} className="hidden md:flex md:w-48 md:justify-end md:pr-3" />
      </div>
    </header>
  );
}

function QuickLinks({ pathname, className }: { pathname: string | null; className: string }) {
  return (
    <div className={`flex items-center gap-1 ${className}`}>
      {QUICK_LINKS.map((link) => {
        const active = link.href !== '/' && isActivePath(pathname, link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-label={link.label}
            title={link.label}
            className={[
              'inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors',
              active ? 'bg-[#111111] text-white' : 'text-[#111111] hover:bg-[#F2F2F2]',
            ].join(' ')}
          >
            <Icon name={link.icon} />
          </Link>
        );
      })}
    </div>
  );
}
