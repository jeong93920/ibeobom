import { after, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { buildImport } from '../../../../../../server/parser/import.ts';
import { ImportError } from '../../../../../../server/parser/types.ts';
import { failureFromError, failuresFromImport } from '../../../../../../server/parser/failures.ts';
import { removeItemLayers } from '@/lib/fitting-render/store';
import { recordImportFailures } from '@/lib/import-failures';
import { fillSizeChange, findSameCartItem, findSizelessCartItem, keepExistingProduct, keepSizeInfo, moreImages, sameColorRows, withColors } from '../../../../../../server/cart/import-merge.ts';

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
  const { product, selectedSize, colors, selectedColor, source } = result;
  // 정보 대기 중으로 담았거나 빠진 정보가 있으면 남긴다 (#27)
  const failures = failuresFromImport(result);
  after(() => recordImportFailures(user.id, failures));

  // products는 사용자가 쓸 수 없는 테이블이라 서버 키로 저장한다.
  const admin = createAdminClient();
  const { data: existing, error: findError } = await admin
    .from('products')
    .select('id, info_status, size_table, options, images')
    .eq('shop', product.shop)
    .eq('shop_product_id', product.shop_product_id)
    .maybeSingle();
  if (findError) {
    console.error('[import] products 조회 실패', findError);
    return errorResponse('DB_ERROR', '상품을 저장하지 못했어요.', 500);
  }

  // 이미 있는 정보를 더 적은 정보로 덮어쓰지 않는다 (server/cart/import-merge.ts)
  const keepExisting = existing && keepExistingProduct(existing, product, source);
  const images = keepExisting ? moreImages(existing.images, product.images) : null;
  const { data: saved, error: saveError } = keepExisting
    ? images
      ? await admin.from('products').update({ images }).eq('id', existing.id).select('*').single()
      : await admin.from('products').select('*').eq('id', existing.id).single()
    : await admin
        .from('products')
        .upsert(
          { ...keepSizeInfo(product, existing), updated_at: new Date().toISOString() },
          { onConflict: 'shop,shop_product_id' },
        )
        .select('*')
        .single();
  if (saveError || !saved) {
    console.error('[import] products 저장 실패', saveError);
    return errorResponse('DB_ERROR', '상품을 저장하지 못했어요.', 500);
  }
  const productId: string = saved.id;

  // 같은 상품이 이미 장바구니에 있으면 다시 넣지 않는다 (본인 권한, RLS 적용)
  // 같은 사이즈, 또는 사이즈 없이 담았으면 가장 최근 항목 (server/cart/import-merge.ts)
  // 사이즈 없이 담긴 항목이 있으면 새로 넣지 않고 이번에 고른 사이즈로 채운다
  const CART_COLUMNS = 'id, product_id, selected_size, status, overrides, created_at';
  const { data: sameProduct } = await supabase
    .from('cart_items')
    .select(CART_COLUMNS)
    .eq('user_id', user.id)
    .eq('product_id', productId)
    .eq('status', 'cart');
  // 같은 사이즈라도 다른 색상으로 담아 둔 것은 다른 옷으로 본다
  const sameColor = sameColorRows(sameProduct ?? [], selectedColor);
  const inCart = findSameCartItem(sameColor, selectedSize);

  let cartItem = inCart;
  const sizeless = inCart ? null : findSizelessCartItem(sameColor, selectedSize);
  if (sizeless) {
    const { data: filled, error: fillError } = await supabase
      .from('cart_items')
      .update(fillSizeChange(sizeless.overrides, selectedSize))
      .eq('id', sizeless.id)
      .eq('user_id', user.id)
      .select(CART_COLUMNS)
      .single();
    if (fillError || !filled) {
      console.error('[import] cart_items 사이즈 채우기 실패', fillError);
      return errorResponse('DB_ERROR', '장바구니에 담지 못했어요.', 500);
    }
    cartItem = filled;
  }
  if (!cartItem) {
    const { data: inserted, error: cartError } = await supabase
      .from('cart_items')
      .insert({
        user_id: user.id,
        product_id: productId,
        selected_size: selectedSize,
        overrides: withColors(null, colors, selectedColor) ?? {},
      })
      .select(CART_COLUMNS)
      .single();
    if (cartError || !inserted) {
      console.error('[import] cart_items 저장 실패', cartError);
      return errorResponse('DB_ERROR', '장바구니에 담지 못했어요.', 500);
    }
    cartItem = inserted;
  }

  // 전에 담아 둔 항목이면 이번에 읽은 색상을 채운다. 실패해도 옷은 담겨 있으니 담기는 성공으로 둔다
  const colored = withColors(cartItem.overrides, colors, selectedColor);
  if (colored) {
    try {
      if (colored.color !== cartItem.overrides?.color) await removeItemLayers(user.id, cartItem.id);
      const { data: updated, error } = await supabase
        .from('cart_items')
        .update({ overrides: colored })
        .eq('id', cartItem.id)
        .eq('user_id', user.id)
        .select(CART_COLUMNS)
        .single();
      if (error) throw error;
      cartItem = updated;
    } catch (e) {
      console.error('[import] 색상 저장 실패', e);
    }
  }

  return NextResponse.json({ product: saved, cartItem }, { status: inCart ? 200 : 201 });
}
