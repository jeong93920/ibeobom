import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  effectiveItem,
  normalizeOverrides,
  normalizeSizeTable,
} from '@/lib/cart/effective';

interface ProductRow {
  id: string;
  shop: 'musinsa' | '29cm';
  shop_product_id: string;
  url: string;
  name: string;
  brand: string;
  price: number;
  images: string[];
  category: string;
  cutout_image_path: string | null;
  options: string[];
  size_table: unknown;
  info_status: 'pending' | 'ready';
}

interface CartQueryRow {
  id: string;
  product_id: string;
  selected_size: string;
  status: 'cart' | 'closet' | 'deleted';
  overrides: unknown;
  created_at: string;
  product: ProductRow | ProductRow[] | null;
}

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: '로그인이 필요합니다.' },
        { status: 401 }
      );
    }

    const { data, error } = await supabase
      .from('cart_items')
      .select(
        `
        id,
        product_id,
        selected_size,
        status,
        overrides,
        created_at,
        product:products (
          id,
          shop,
          shop_product_id,
          url,
          name,
          brand,
          price,
          images,
          category,
          cutout_image_path,
          options,
          size_table,
          info_status
        )
      `
      )
      .eq('user_id', user.id)
      .eq('status', 'cart')
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json(
        { error: '장바구니를 불러오지 못했습니다.' },
        { status: 500 }
      );
    }

    const rows = (data ?? []) as unknown as CartQueryRow[];

    const items = rows
      .map((row) => {
        const rawProduct = Array.isArray(row.product)
          ? (row.product[0] ?? null)
          : row.product;

        if (!rawProduct) return null;

        const overrides = normalizeOverrides(row.overrides);
        const product = {
          ...rawProduct,
          images: Array.isArray(rawProduct.images) ? rawProduct.images : [],
          options: Array.isArray(rawProduct.options) ? rawProduct.options : [],
          size_table: normalizeSizeTable(rawProduct.size_table),
        };

        const effective = effectiveItem(
          { selected_size: row.selected_size, overrides },
          product
        );

        return {
          id: row.id,
          product_id: row.product_id,
          selected_size: row.selected_size,
          status: row.status,
          overrides,
          needs_fix: effective.needsFix,
          created_at: row.created_at,
          product,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    const total_price = items.reduce(
      (sum, item) => sum + (Number(item.product.price) || 0),
      0
    );

    return NextResponse.json({ items, total_price });
  } catch {
    return NextResponse.json(
      { error: '서버 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}