export type NavItem = { href: string; label: string };

export const NAV_ITEMS: NavItem[] = [
  { href: '/cart', label: '장바구니' },
  { href: '/fitting-room', label: '피팅룸' },
  { href: '/ai-fitting', label: 'AI 피팅' },
  { href: '/add', label: '링크로 담기' },
  { href: '/compare', label: '코디 비교' },
  { href: '/closet', label: '내 옷장' },
  { href: '/body-profile', label: '마네킹 설정' },
];

// /cart/123/fix처럼 아래 화면에 있어도 위 메뉴가 표시되게 한다.
export function isActivePath(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}