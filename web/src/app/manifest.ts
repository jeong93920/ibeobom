import type { MetadataRoute } from 'next';

// 홈 화면에 추가하면 앱처럼 열리고, 안드로이드 공유 목록에 "입어봄"이 나온다 (#26).
// 공유하면 /add?title=&text=&url= 로 열린다. 담기는 사용자가 한 번 눌러야 된다.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: '입어봄',
    short_name: '입어봄',
    description: '장바구니 옷과 내 옷장 옷을 실제 치수대로 입혀보고 사이즈를 확인하세요.',
    lang: 'ko',
    start_url: '/cart',
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    icons: [
      { src: '/brand/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/brand/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    share_target: {
      action: '/add',
      method: 'GET',
      enctype: 'application/x-www-form-urlencoded',
      params: { title: 'title', text: 'text', url: 'url' },
    },
  };
}
