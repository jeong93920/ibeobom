import Link from 'next/link';
import { Logo } from '@/components/ui/Logo';

const REPO = 'https://github.com/jeong93920/ibeobom';

const COLUMNS = [
  {
    title: '입어보기',
    links: [
      { href: '/cart', label: '장바구니' },
      { href: '/ai-fitting', label: 'AI 피팅' },
      { href: '/fitting-room', label: '코디 보드' },
      { href: '/compare', label: '코디 비교' },
    ],
  },
  {
    title: '내 정보',
    links: [
      { href: '/closet', label: '내 옷장' },
      { href: '/body-profile', label: '마네킹 설정' },
      { href: '/add', label: '링크로 담기' },
    ],
  },
];

export default function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-[#E8ECF0] bg-white">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-5 py-12 sm:px-8 md:flex-row md:justify-between">
        <div className="max-w-xs">
          <Logo variant="ruler" className="text-[30px] text-[#0F1217]" />
          <p className="mt-2 text-sm leading-6 text-[#6E7783]">
            사기 전에, 장바구니 옷을 내 체형 마네킹에 실제 치수대로 입혀 보는 피팅룸.
          </p>
        </div>
        <div className="flex gap-14">
          {COLUMNS.map((col) => (
            <div key={col.title}>
              <p className="text-sm font-semibold text-[#0F1217]">{col.title}</p>
              <ul className="mt-3 flex flex-col gap-2">
                {col.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="text-sm text-[#6E7783] hover:text-[#0F1217]">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="border-t border-[#EEF1F4]">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5 text-xs text-[#939BA6] sm:px-8">
          <span>© 2026 입어봄 · 인공지능 프로그래밍 기말 프로젝트</span>
          <a href={REPO} target="_blank" rel="noopener noreferrer" className="hover:text-[#0F1217]">
            GitHub
          </a>
        </div>
      </div>
    </footer>
  );
}
