import { after, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { buildImport } from '../../../../../../server/parser/import.ts';
import { ImportError } from '../../../../../../server/parser/types.ts';
import { failureFromError, failuresFromImport } from '../../../../../../server/parser/failures.ts';
import { recordImportFailures } from '@/lib/import-failures';

function errorResponse(code: string, message: string, status: number) {
  return NextResponse.json({ error: { code, message } }, { status });
}

// POST /api/products/import
// 본문: { url: string, page?: PagePayload, selectedSize?: string } (server/parser/types.ts)
// - 확장 프로그램: 화면에서 읽은 정보(page)를 같이 보냄 → 바로 "ready"
// - 모바일 링크·공유: url만 보냄 → "정보 대기 중"(pending). 무신사 페이지에는 서버가 요청하지 않음 (#3)
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse('INVALID_REQUEST', '요청 형식이 올바르지 않아요.', 400);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요해요.', 401);
  }

  let result;
  try {
    result = await buildImport(body);
  } catch (e) {
    if (e instanceof ImportError) {
      const failure = failureFromError(e);
      // 실패 기록은 응답을 보낸 뒤에 남긴다 (담기 응답을 늦추지 않게)
      if (failure) after(() => recordImportFailures(user.id, [failure]));
      return errorResponse(e.code, e.message, e.status);
    }
    throw e;
  }
  const { product, selectedSize } = result;
  // 정보 대기 중으로 담았거나 빠진 정보가 있으면 남긴다 (#27)
  const failures = failuresFromImport(result);
  after(() => recordImportFailures(user.id, failures));

  // products는 사용자가 쓸 수 없는 테이블이라 서버 키로 저장한다.
  const admin = createAdminClient();
  const { data: existing, error: findError } = await admin
    .from('products')
    .select('id, info_status')
    .eq('shop', product.shop)
    .eq('shop_product_id', product.shop_product_id)
    .maybeSingle();
  if (findError) {
    console.error('[import] products 조회 실패', findError);
    return errorResponse('DB_ERROR', '상품을 저장하지 못했어요.', 500);
  }

  // 이미 정보가 있는 상품을 "정보 대기 중"으로 덮어쓰지 않는다
  const keepExisting = existing && product.info_status === 'pending';
  const { data: saved, error: saveError } = keepExisting
    ? await admin.from('products').select('*').eq('id', existing.id).single()
    : await admin
        .from('products')
        .upsert(
          { ...product, updated_at: new Date().toISOString() },
          { onConflict: 'shop,shop_product_id' },
        )
        .select('*')
        .single();
  if (saveError || !saved) {
    console.error('[import] products 저장 실패', saveError);
    return errorResponse('DB_ERROR', '상품을 저장하지 못했어요.', 500);
  }
  const productId: string = saved.id;

  // 같은 상품·같은 사이즈가 이미 장바구니에 있으면 다시 넣지 않는다 (본인 권한, RLS 적용)
  const { data: inCart } = await supabase
    .from('cart_items')
    .select('id, product_id, selected_size, status, created_at')
    .eq('user_id', user.id)
    .eq('product_id', productId)
    .eq('selected_size', selectedSize)
    .eq('status', 'cart')
    .maybeSingle();

  let cartItem = inCart;
  if (!cartItem) {
    const { data: inserted, error: cartError } = await supabase
      .from('cart_items')
      .insert({ user_id: user.id, product_id: productId, selected_size: selectedSize })
      .select('id, product_id, selected_size, status, created_at')
      .single();
    if (cartError || !inserted) {
      console.error('[import] cart_items 저장 실패', cartError);
      return errorResponse('DB_ERROR', '장바구니에 담지 못했어요.', 500);
    }
    cartItem = inserted;
  }

  return NextResponse.json({ product: saved, cartItem }, { status: inCart ? 200 : 201 });
}
