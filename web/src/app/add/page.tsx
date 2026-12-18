import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { addPathFor, sharedText } from '../../../../server/parser/paste.ts';
import PasteForm from './PasteForm';

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

// /add?text=&url=&title= (#26)
// 모바일에서 쇼핑몰 앱 "공유하기"로 얻은 링크를 붙여넣어 담는 화면.
// 주소 값은 PWA 공유하기(share_target)가 채워서 연다. 입력칸에 미리 넣기만 하고 담기는 사용자가 누른다.
export default function AddPage(props: PageProps<'/add'>) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-gray-500">불러오는 중…</p>}>
      <AddContent {...props} />
    </Suspense>
  );
}

async function AddContent({ searchParams }: PageProps<'/add'>) {
  // 로그인 확인(Supabase)이 쿠키와 현재 시각을 읽으므로 요청 때만 그린다 (cacheComponents)
  await connection();
  const q = await searchParams;
  const initialText = sharedText({ title: first(q.title), text: first(q.text), url: first(q.url) });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return (
      <main className="mx-auto flex min-h-[calc(100svh-var(--site-nav-height))] max-w-lg flex-col items-center justify-center gap-3 p-6 text-center">
        <h1 className="text-lg font-semibold">로그인이 필요해요</h1>
        <p className="text-sm text-gray-500">
          {initialText ? '로그인하면 공유한 링크로 바로 돌아와요.' : '로그인하면 링크로 옷을 담을 수 있어요.'}
        </p>
        <Link href={`/?next=${encodeURIComponent(addPathFor(initialText))}`} className="text-sm text-gray-500 underline">
          로그인하러 가기
        </Link>
      </main>
    );
  }

  return <PasteForm initialText={initialText} />;
}
