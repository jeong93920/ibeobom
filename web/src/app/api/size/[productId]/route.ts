import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { normalizeOverrides } from '@/lib/cart/effective';

import { buildComparisonTable } from '../../../../../../server/size/comparison-table.ts';
import { normalizeSizeTable } from '../../../../../../server/size/normalize.ts';
import { compareSizes } from '../../../../../../server/size/compare.ts';
import { explainSizeComparison } from '../../../../../../server/size/explain.ts';

import type { RawSizeTable } from '../../../../../../server/parser/types.ts';
import type { Product } from '../../../../../../shared/types.ts';

function errorResponse(code: string, message: string, status: number) {
  return NextResponse.json(
    { error: message, code },
    { status, headers: { 'Cache-Control': 'private, no-store' } },
  );
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isMeasurementList(value: unknown): value is RawSizeTable['rows'][number]['measurements'] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        isObject(item) &&
        typeof item.name === 'string' &&
        typeof item.value === 'number' &&
        (item.basis === undefined || item.basis === 'flat' || item.basis === 'circumference'),
    )
  );
}

function isRawSizeTable(value: unknown): value is RawSizeTable {
  return (
    isObject(value) &&
    value.unit === 'cm' &&
    Array.isArray(value.rows) &&
    value.rows.every(
      (row) => isObject(row) && typeof row.size === 'string' && isMeasurementList(row.measurements),
    )
  );
}

// GET /api/size/:productId (#16)
// cartItemId가 있으면 본인의 장바구니 수정값을 반영한다.
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ productId: string }> },
) {
  try {
    const { productId } = await context.params;
    const cartItemId = request.nextUrl.searchParams.get('cartItemId');

    if (!UUID_PATTERN.test(productId) || (cartItemId !== null && !UUID_PATTERN.test(cartItemId))) {
      return errorResponse('INVALID_ID', '잘못된 요청 ID입니다.', 400);
    }

    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
    }

    const { data: product, error: productError } = await supabase
      .from('products')
      .select('id, name, brand, category, images, size_table, info_status')
      .eq('id', productId)
      .maybeSingle();

    if (productError) {
      return errorResponse('DB_ERROR', '상품 정보를 불러오지 못했어요.', 500);
    }

    if (!product) {
      return errorResponse('PRODUCT_NOT_FOUND', '상품을 찾을 수 없어요.', 404);
    }

    let item:
      | {
          selected_size: string;
          overrides: ReturnType<typeof normalizeOverrides>;
        }
      | undefined;

    if (cartItemId !== null) {
      const { data: cartItem, error: cartError } = await supabase
        .from('cart_items')
        .select('selected_size, overrides')
        .eq('id', cartItemId)
        .eq('user_id', user.id)
        .eq('product_id', productId)
        .eq('status', 'cart')
        .maybeSingle();

      if (cartError) {
        return errorResponse('DB_ERROR', '장바구니 정보를 불러오지 못했어요.', 500);
      }

      if (!cartItem) {
        return errorResponse('CART_ITEM_NOT_FOUND', '해당 장바구니 항목을 찾을 수 없어요.', 404);
      }

      const overrides = normalizeOverrides(cartItem.overrides);

      if (
        (overrides.category !== undefined &&
          !['top', 'bottom', 'outer'].includes(overrides.category)) ||
        (overrides.measurements !== undefined && !isMeasurementList(overrides.measurements)) ||
        (overrides.measurementsSize !== undefined && typeof overrides.measurementsSize !== 'string')
      ) {
        return errorResponse(
          'INVALID_MEASUREMENTS',
          '사용자 수정 실측 정보가 올바르지 않아요.',
          422,
        );
      }

      item = {
        selected_size: cartItem.selected_size,
        overrides: {
          category: overrides.category,
          measurements: overrides.measurements,
          measurementsSize: overrides.measurementsSize,
        },
      };
    }

    const category: Product['category'] =
      product.category === 'top' || product.category === 'bottom' || product.category === 'outer'
        ? product.category
        : 'other';

    if (product.size_table !== null && !isRawSizeTable(product.size_table)) {
      return errorResponse('INVALID_SIZE_TABLE', '상품 실측표 형식이 올바르지 않아요.', 422);
    }

    const effective = buildComparisonTable(
      {
        name: product.name,
        brand: product.brand,
        category,
        images: Array.isArray(product.images) ? product.images : [],
        size_table: product.size_table,
        info_status: product.info_status,
      },
      item,
    );

    if (effective.category === 'other') {
      return errorResponse('UNSUPPORTED_CATEGORY', '옷 종류를 먼저 입력해 주세요.', 422);
    }

    if (!effective.sizeTable) {
      return errorResponse('SIZE_TABLE_NOT_FOUND', '상품의 실측 정보를 먼저 입력해 주세요.', 422);
    }

    const normalized = normalizeSizeTable({
      ...effective.sizeTable,
      category: effective.category,
    });

    if (!normalized.success) {
      return errorResponse(
        'NORMALIZATION_FAILED',
        '상품의 실측 정보를 비교 가능한 형식으로 변환하지 못했어요.',
        422,
      );
    }

    const referenceCategory = effective.category === 'bottom' ? 'bottom' : 'top';

    const { data: reference, error: referenceError } = await supabase
      .from('reference_garments')
      .select('category, measurements')
      .eq('user_id', user.id)
      .eq('category', referenceCategory)
      .maybeSingle();

    if (referenceError) {
      return errorResponse('DB_ERROR', '기준 옷을 불러오지 못했어요.', 500);
    }

    if (!reference) {
      return errorResponse(
        'REFERENCE_GARMENT_NOT_FOUND',
        '잘 맞는 기준 옷을 먼저 등록해 주세요.',
        422,
      );
    }

    if (!isObject(reference.measurements)) {
      return errorResponse(
        'INVALID_REFERENCE_GARMENT',
        '기준 옷의 실측 정보가 올바르지 않아요.',
        422,
      );
    }

    const measurements: Record<string, number> = {};

    for (const [key, value] of Object.entries(reference.measurements)) {
      if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
        measurements[key] = value;
      }
    }

    const comparison = compareSizes(normalized.data, {
      category: referenceCategory,
      measurements,
    });

    const explanation = await explainSizeComparison(comparison);

    return NextResponse.json(
      {
        productId,
        cartItemId,
        category: effective.category,
        selectedSize: item?.selected_size ?? null,
        ...comparison,
        ...explanation,
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    console.error('[size] 사이즈 비교 실패', error);
    return errorResponse('SERVER_ERROR', '서버 오류가 발생했습니다.', 500);
  }
}
