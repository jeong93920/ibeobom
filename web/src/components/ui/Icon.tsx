// 화면 곳곳에 쓰는 선 아이콘. 아이콘 꾸러미를 새로 받지 않으려고 필요한 것만 그린다.
import type { SVGProps } from 'react';

const PATHS = {
  bag: 'M6 7h12l-1 13H7L6 7Zm3 0a3 3 0 0 1 6 0',
  link: 'M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0',
  arrowRight: 'M5 12h14m-6-6 6 6-6 6',
  arrowLeft: 'M19 12H5m6-6-6 6 6 6',
  arrowUpRight: 'M7 17 17 7M8 7h9v9',
  hanger: 'M12 6a2 2 0 1 1 2 2c-1 .5-2 1-2 2l9 6a1 1 0 0 1-.6 1.8H3.6A1 1 0 0 1 3 16l9-6',
  grid: 'M4 4h7v7H4V4Zm9 0h7v7h-7V4ZM4 13h7v7H4v-7Zm9 0h7v7h-7v-7Z',
  shirt: 'M8 4 3 7l2 4 2-1v10h10V10l2 1 2-4-5-3a3 3 0 0 1-6 0Z',
  pants: 'M7 3h10l1 18h-4l-2-11-2 11H6L7 3Z',
  jacket: 'M8 3 4 6v15h6V9l2-3 2 3v12h6V6l-4-3-4 3-4-3Z',
  tag: 'M3 12V4h8l10 10-8 8L3 12Zm5-5h.01',
  check: 'm5 12 5 5L20 7',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  extension: 'M10 4a2 2 0 1 1 4 0v2h4v4h-2a2 2 0 1 0 0 4h2v4h-4v-2a2 2 0 1 0-4 0v2H6v-4h2a2 2 0 1 0 0-4H6V6h4V4Z',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18, ...props }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
