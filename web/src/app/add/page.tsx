import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { PageHeader } from '@/components/ui/PageHeader';
import { StateView } from '@/components/ui/StateView';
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
    <Suspense fallback={<p className="p-6 text-sm text-slate-500">불러오는 중…</p>}>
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
      <main className="mx-auto w-full max-w-6xl px-4 pb-10 pt-8 sm:px-8">
        <PageHeader label="Paste a link" word="Add" title="링크로 옷 담기" />
        <StateView
          type="empty"
          title="로그인이 필요해요"
          description={initialText ? '로그인하면 공유한 링크로 바로 돌아와요.' : '로그인하면 링크로 옷을 담을 수 있어요.'}
          extra={
            <Link
              href={`/login?next=${encodeURIComponent(addPathFor(initialText))}`}
              className="inline-flex h-10 items-center bg-[#0F1217] px-5 text-sm font-semibold text-white hover:bg-[#2D333C]"
            >
              로그인하러 가기
            </Link>
          }
        />
      </main>
    );
  }

  // 다른 링크로 다시 들어오면 앞에서 담은 화면이 남지 않게 새로 만든다
  return <PasteForm key={initialText} initialText={initialText} />;
}
