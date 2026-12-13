import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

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
  info_status: 'pending' | 'ready';
}

interface CartQueryRow {
  id: string;
  product_id: string;
  selected_size: string;
  status: 'cart' | 'closet' | 'deleted';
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
        const product = Array.isArray(row.product)
          ? (row.product[0] ?? null)
          : row.product;

        if (!product) return null;

        return {
          id: row.id,
          product_id: row.product_id,
          selected_size: row.selected_size,
          status: row.status,
          created_at: row.created_at,
          product: {
            ...product,
            images: Array.isArray(product.images) ? product.images : [],
            options: Array.isArray(product.options) ? product.options : [],
          },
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