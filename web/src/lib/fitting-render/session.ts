// 피팅룸 API 공통: 로그인 확인, 내 마네킹(체형 + 확정 버전), 장바구니 옷 하나
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { fromCart, type CartEntry } from '@/lib/fitting/room-items';
import { isVersion } from './store';

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status });

export async function session() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile, error } = await supabase
    .from('body_profiles')
    .select('height, weight, detail_measurements')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw error;
  const detail = (profile?.detail_measurements ?? {}) as Record<string, unknown>;
  const version = isVersion(detail.fitting_version) ? detail.fitting_version : null;
  return { supabase, user, profile, detail, version };
}

export async function cartEntry(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await supabase
    .from('cart_items')
    .select('id, selected_size, overrides, product:products ( name, brand, category, images, size_table, info_status )')
    .eq('user_id', userId)
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = data as unknown as CartEntry & { product: CartEntry['product'] | CartEntry['product'][] };
  const product = Array.isArray(row.product) ? row.product[0] : row.product;
  if (!product) return null;
  const entry: CartEntry = { ...row, overrides: row.overrides ?? {}, product: { ...product, images: Array.isArray(product.images) ? product.images : [] } };
  return fromCart(entry);
}
