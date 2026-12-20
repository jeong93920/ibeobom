import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { effectiveItem } from '../../../../../../shared/effective-item.ts';
import { safeBack } from '../../../../../../shared/safe-back.ts';
import type { CartItemOverrides, Product } from '../../../../../../shared/types.ts';
import FixForm from './FixForm';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;


function Message({ title, href = '/cart', label = '장바구니로' }: { title: string; href?: string; label?: string }) {
  return (
    <main className="mx-auto flex min-h-[calc(100svh-var(--site-nav-height))] max-w-lg flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-lg font-semibold">{title}</h1>
      <Link href={href} className="text-sm text-slate-500 underline">
        {label}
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
    <Suspense fallback={<p className="p-6 text-sm text-slate-500">불러오는 중…</p>}>
      <FixContent {...props} />
    </Suspense>
  );
}

async function FixContent({ params, searchParams }: PageProps<'/cart/[id]/fix'>) {
  // 로그인 확인(Supabase)이 현재 시각을 읽으므로 미리 그리기를 여기서 멈추고 요청 때만 실행한다
  await connection();
  const { id } = await params;
  const back = safeBack((await searchParams).back, '/cart'); // back이 없거나 이상하면 장바구니로

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return <Message title="로그인이 필요해요" href="/login?next=%2Fcart" label="로그인하러 가기" />;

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
    // 사이즈나 직접 고친 값이 달라졌으면 예전 입력칸이 남지 않게 새로 만든다
    <FixForm
      key={`${item.id}-${item.selected_size}-${JSON.stringify(overrides)}`}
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
        // 실측이 빈 줄은 없는 것으로 본다 (effectiveItem과 같은 기준)
        sizesWithTable: product.size_table?.rows.filter((r) => r.measurements.length).map((r) => r.size) ?? [],
      }}
      initial={{ overrides, selectedSize: item.selected_size, needsFix: effective.needsFix }}
    />
  );
}
