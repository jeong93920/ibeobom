// 피팅룸 API 공통: 로그인 확인, 내 마네킹(체형 + 확정 버전), 입힐 옷 하나
import { NextResponse } from 'next/server';
import { CLOSET_BUCKET, isOwnPhoto } from '@/lib/closet/closet';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { fromCart, fromCloset, type CartEntry, type RoomItem } from '@/lib/fitting/room-items';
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

async function cartEntry(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, id: string) {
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

/**
 * 입힐 옷 하나. 장바구니 옷과 산 옷(cart_items), 내 옷장에 사진으로 올린 옷(closet_items)을 모두 찾는다.
 * photoPath: 올린 사진이 있는 곳. 장바구니 옷과 산 옷은 쇼핑몰 사진을 쓰니 null
 */
export async function fittingItem(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  id: string,
): Promise<{ item: RoomItem; photoPath: string | null } | null> {
  const fromShop = await cartEntry(supabase, userId, id);
  if (fromShop) return { item: fromShop, photoPath: null };
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await supabase
    .from('closet_items')
    .select('id, category, cutout_image_path, measurements')
    .eq('user_id', userId)
    .eq('source', 'uploaded')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  // 경로는 사용자가 고칠 수 있는 값이라, 관리자 권한으로 읽기 전에 본인 사진인지 확인한다
  if (!data || !isOwnPhoto(userId, data.cutout_image_path)) return null;
  const item = fromCloset({
    id: data.id,
    source: 'uploaded',
    category: data.category,
    name: '',
    brand: null,
    image_url: null,
    selected_size: null,
    size_table: null,
    measurements: data.measurements,
  });
  return { item, photoPath: data.cutout_image_path };
}

export async function closetPhoto(path: string): Promise<Buffer> {
  const { data, error } = await createAdminClient().storage.from(CLOSET_BUCKET).download(path);
  if (error) throw error;
  return Buffer.from(await data.arrayBuffer());
}
