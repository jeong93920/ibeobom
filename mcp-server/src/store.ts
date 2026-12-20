// 로그인한 사용자의 장바구니, 옷장, 기준 옷을 읽고 코디를 저장한다.
// 서버 전용 키를 쓰지 않는다. 공개 키와 본인 로그인만 쓰므로 DB 규칙(RLS)이 남의 데이터를 막아 준다.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { LookItem } from '../../web/src/lib/looks/looks.ts';
import {
  fromCartRow,
  fromUploadedRow,
  toMeasurements,
  type CartRow,
  type Garment,
  type Measurements,
  type UploadedRow,
} from './garments.ts';

/** 사용자에게 그대로 보여 줘도 되는 오류 */
export class UserError extends Error {}

export interface Store {
  cart(): Promise<Garment[]>;
  closet(): Promise<Garment[]>;
  reference(category: 'top' | 'bottom'): Promise<Measurements | null>;
  saveLook(name: string, items: LookItem[]): Promise<void>;
}

const CART_COLUMNS =
  'id, selected_size, overrides, product:products(shop, url, name, brand, price, category, images, size_table, info_status)';

export function supabaseStore(db: SupabaseClient): Store {
  async function userId(): Promise<string> {
    const { data } = await db.auth.getUser();
    if (!data.user) {
      throw new UserError(
        '입어봄에 로그인되어 있지 않아요. mcp-server 폴더에서 npm run login을 실행해 주세요.',
      );
    }
    return data.user.id;
  }

  function check(error: unknown, message: string) {
    if (!error) return;
    console.error(message, error);
    throw new UserError(message);
  }

  async function rows(user: string, status: 'cart' | 'closet'): Promise<Garment[]> {
    const { data, error } = await db
      .from('cart_items')
      .select(CART_COLUMNS)
      .eq('user_id', user)
      .eq('status', status)
      .order('created_at', { ascending: false });
    check(error, status === 'cart' ? '장바구니를 불러오지 못했어요.' : '옷장을 불러오지 못했어요.');
    return ((data ?? []) as unknown as CartRow[]).flatMap((row) => fromCartRow(row, status) ?? []);
  }

  return {
    async cart() {
      return rows(await userId(), 'cart');
    },
    async closet() {
      const user = await userId();
      const [bought, uploaded] = await Promise.all([
        rows(user, 'closet'),
        db
          .from('closet_items')
          .select('id, category, measurements')
          .eq('user_id', user)
          .eq('source', 'uploaded')
          .order('created_at', { ascending: false }),
      ]);
      check(uploaded.error, '옷장을 불러오지 못했어요.');
      return [...bought, ...((uploaded.data ?? []) as UploadedRow[]).map(fromUploadedRow)];
    },
    async reference(category) {
      const { data, error } = await db
        .from('reference_garments')
        .select('measurements')
        .eq('user_id', await userId())
        .eq('category', category)
        .limit(1);
      check(error, '기준 옷을 불러오지 못했어요.');
      return toMeasurements(data?.[0]?.measurements);
    },
    async saveLook(name, items) {
      const { error } = await db.from('looks').insert({ user_id: await userId(), name, items });
      check(error, '코디를 저장하지 못했어요.');
    },
  };
}
