import type { Metadata } from 'next';
import { Inter, Noto_Sans_KR } from 'next/font/google';
import './globals.css';
import SiteFooter from '@/components/layout/SiteFooter';
import SiteNav from '@/components/layout/SiteNav';

const notoSansKr = Noto_Sans_KR({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-noto-sans-kr',
  display: 'swap',
});

// 로고 글자 (굵기 100~900을 자유롭게 쓰는 가변 글꼴)
const inter = Inter({
  subsets: ['latin'],
  variable: '--font-logo',
  display: 'swap',
});

export const metadata: Metadata = {
  title: '입어봄 | 온라인 가상 피팅룸',
  description: '장바구니 옷과 내 옷장 옷을 실제 치수대로 입혀보고 사이즈를 확인하세요.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className={`${notoSansKr.variable} ${inter.variable}`}>
      <body className="min-h-screen bg-white text-[#0F1217] antialiased">
        <SiteNav />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}