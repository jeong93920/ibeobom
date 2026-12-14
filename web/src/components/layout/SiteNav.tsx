'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { NAV_ITEMS, isActivePath } from './nav-items';

export default function SiteNav() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5E5E5] bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-12 w-full max-w-3xl items-center gap-3 px-4">
        <Link href="/" className="shrink-0 text-base font-bold text-[#111111]">
          입어봄
        </Link>
        <nav aria-label="주요 메뉴" className="min-w-0 flex-1">
          <ul className="flex items-center gap-1 overflow-x-auto whitespace-nowrap">
            {NAV_ITEMS.map((item) => {
              const active = isActivePath(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={
                      active
                        ? 'inline-flex h-8 items-center rounded-full bg-[#111111] px-3 text-sm font-semibold text-white'
                        : 'inline-flex h-8 items-center rounded-full px-3 text-sm text-[#666666] hover:bg-[#F5F5F5] hover:text-[#111111]'
                    }
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </header>
  );
}
