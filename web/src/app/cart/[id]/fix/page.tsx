import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { effectiveItem } from '../../../../../../shared/effective-item.ts';
import type { CartItemOverrides, Product } from '../../../../../../shared/types.ts';
import FixForm from './FixForm';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 저장 뒤 돌아갈 곳. 우리 사이트 안의 경로만 받는다 (다른 사이트로 보내는 링크 악용 방지) */
function safeBack(back: string | string[] | undefined): string {
  const b = Array.isArray(back) ? back[0] : back;
  return b && b.startsWith('/') && !b.startsWith('//') && !b.startsWith('/\\') ? b : '/';
}

function Message({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-lg font-semibold">{title}</h1>
      {children}
      <Link href="/" className="text-sm text-gray-500 underline">
        처음으로
      </Link>
    </main>
  );
}

// /cart/:id/fix?back=/cart (#27)
// 담기에 실패했거나 정보가 비어 있는 옷을 사용자가 직접 채우는 페이지.
// 장바구니(D)와 피팅룸(B)은 effectiveItem(...).needsFix가 비어 있지 않으면 이 주소로 링크만 건다.
export default function FixPage(props: PageProps<'/cart/[id]/fix'>) {
  // 로그인 쿠키와 주소 값을 읽기 때문에 미리 만들어 둘 수 없다 (cacheComponents). 불러오는 동안 자리만 보여 준다
  return (
    <Suspense fallback={<p className="p-6 text-sm text-gray-500">불러오는 중…</p>}>
      <FixContent {...props} />
    </Suspense>
  );
}

async function FixContent({ params, searchParams }: PageProps<'/cart/[id]/fix'>) {
  // 로그인 확인(Supabase)이 현재 시각을 읽으므로 미리 그리기를 여기서 멈추고 요청 때만 실행한다
  await connection();
  const { id } = await params;
  const back = safeBack((await searchParams).back);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return <Message title="로그인이 필요해요" />;

  if (!UUID.test(id)) return <Message title="장바구니에서 이 옷을 찾을 수 없어요" />;

  // 본인 항목만 보인다 (RLS "본인만")
  const { data: item } = await supabase
    .from('cart_items')
    .select('*, product:products(*)')
    .eq('id', id)
    .eq('user_id', user.id)
    .neq('status', 'deleted')
    .maybeSingle();
  if (!item || !item.product) return <Message title="장바구니에서 이 옷을 찾을 수 없어요" />;

  const product = (Array.isArray(item.product) ? item.product[0] : item.product) as Product;
  const overrides: CartItemOverrides = item.overrides ?? {};
  const effective = effectiveItem({ selected_size: item.selected_size, overrides }, product);

  return (
    <FixForm
      cartItemId={item.id}
      back={back}
      product={{
        shop: product.shop,
        url: product.url,
        name: product.name,
        brand: product.brand,
        category: product.category,
        images: product.images,
        options: product.options,
        pending: product.info_status === 'pending',
        sizesWithTable: product.size_table?.rows.map((r) => r.size) ?? [],
      }}
      initial={{ overrides, selectedSize: item.selected_size, needsFix: effective.needsFix }}
    />
  );
}
