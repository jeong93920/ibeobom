'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { Logo } from '@/components/ui/Logo';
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

const EXTENSION_GUIDE = 'https://github.com/jeong93920/ibeobom/blob/main/docs/extension.md';
const REPO = 'https://github.com/jeong93920/ibeobom';

const QUICK_LINKS: { href: string; label: string; icon: IconName }[] = [
  { href: '/add', label: '담기', icon: 'link' },
  { href: '/closet', label: '옷장', icon: 'hanger' },
  { href: '/cart', label: '장바구니', icon: 'bag' },
];

function NavBar({ pathname }: { pathname: string | null }) {
  return (
    <header className="sticky top-0 z-40">
      <div className="hidden h-8 items-center justify-between bg-[#0F1217] px-5 text-[11px] font-medium tracking-[0.08em] text-white md:flex">
        <span>무신사 · 29CM 옷을 한곳에서 입어보기</span>
        <span className="flex items-center gap-3">
          <a href={EXTENSION_GUIDE} target="_blank" rel="noopener noreferrer" className="hover:opacity-70">
            확장 프로그램
          </a>
          <span className="opacity-40">|</span>
          <a href={REPO} target="_blank" rel="noopener noreferrer" className="hover:opacity-70">
            GITHUB
          </a>
        </span>
      </div>

      <div className="border-b border-black/5 bg-[#F3F5F8]">
        <div className="flex h-12 items-center justify-between pl-4 pr-1 md:grid md:h-16 md:grid-cols-[1fr_auto_1fr] md:px-6">
          <Link href="/" aria-label="입어봄 첫 화면" className="w-fit text-[22px] text-[#0F1217] md:text-[26px]">
            <Logo variant="ruler" />
          </Link>
          <nav aria-label="주요 메뉴" className="hidden h-full md:block">
            <MenuList pathname={pathname} className="h-full gap-5 lg:gap-7" />
          </nav>
          <QuickLinks pathname={pathname} />
        </div>
        <nav aria-label="주요 메뉴" className="border-t border-black/5 md:hidden">
          <MenuList pathname={pathname} className="h-10 gap-5 overflow-x-auto px-4" />
        </nav>
      </div>
    </header>
  );
}

function MenuList({ pathname, className }: { pathname: string | null; className: string }) {
  return (
    <ul className={`flex items-stretch whitespace-nowrap ${className}`}>
      {NAV_ITEMS.map((item) => {
        const active = isActivePath(pathname, item.href);
        return (
          <li key={item.href} className="shrink-0">
            <Link
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={[
                'inline-flex h-full items-center border-b-2 pt-0.5 text-[12px] font-semibold tracking-[0.04em]',
                active ? 'border-[#0F1217] text-[#0F1217]' : 'border-transparent text-[#4F5864] hover:text-[#0F1217]',
              ].join(' ')}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function QuickLinks({ pathname }: { pathname: string | null }) {
  return (
    <div className="flex items-center justify-end md:gap-5">
      {QUICK_LINKS.map((link) => {
        const active = isActivePath(pathname, link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-label={link.label}
            title={link.label}
            className={[
              'inline-flex h-10 min-w-10 items-center justify-center gap-1.5 text-[12px] font-semibold tracking-[0.04em] md:h-auto md:min-w-0',
              active ? 'text-[#0F1217] underline underline-offset-4' : 'text-[#0F1217] hover:opacity-60',
            ].join(' ')}
          >
            <Icon name={link.icon} size={17} />
            <span className="hidden lg:inline">{link.label}</span>
          </Link>
        );
      })}
    </div>
  );
}
