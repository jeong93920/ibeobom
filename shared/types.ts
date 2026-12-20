import type { RawSizeTable } from '../server/parser/types.ts';

export type ShopType = 'musinsa' | '29cm';
export type GarmentCategory = 'top' | 'bottom';
export type CartStatus = 'cart' | 'closet' | 'deleted';
export type ClosetSource = 'purchased' | 'uploaded';

export interface User {
  id: string;
  name: string | null;
  created_at: string;
}

export interface BodyProfile {
  user_id: string;
  height: number;
  weight: number;
  body_type: string;
  detail_measurements: Record<string, number> | null;
  updated_at: string;
}

export interface ReferenceGarment {
  id: string;
  user_id: string;
  category: GarmentCategory;
  measurements: Record<string, number>;
  source: string;
  created_at: string;
}

export interface Product {
  id: string;
  shop: ShopType;
  shop_product_id: string;
  url: string;
  name: string;
  brand: string;
  price: number;
  images: string[];
  // 담기 코드가 넣는 값 (server/parser/import.ts guessCategory)
  category: 'top' | 'bottom' | 'outer' | 'other';
  cutout_image_path: string | null;
  options: string[];
  // 쇼핑몰 실측표 원본. 공통 형식 변환은 C의 normalizeSizeTable
  size_table: RawSizeTable | null;
  info_status: 'pending' | 'ready';
  updated_at: string;
}

export interface CartItem {
  id: string;
  user_id: string;
  product_id: string;
  selected_size: string;
  status: CartStatus;
  // 사용자가 "정보 채우기"로 고친 값. 이 사용자의 장바구니에만 적용됨 (#27)
  overrides: CartItemOverrides;
  created_at: string;
}

export interface OverrideMeasurement {
  name: string;
  value: number;
  basis?: 'flat' | 'circumference';
}

// 담기에 실패했거나 정보가 비어 있을 때 사용자가 직접 채운 값 (#27)
// products는 모든 사용자가 같이 쓰기 때문에 고친 값은 cart_items에 따로 둔다.
export interface CartItemOverrides {
  // 정보 대기 중 상품의 이름
  name?: string;
  category?: 'top' | 'bottom' | 'outer';
  // 상품 이미지 중 사용자가 고른 것 (products.images 안의 값만)
  imageUrl?: string;
  // 고른 색상. AI 피팅이 이 색으로 입힌다
  color?: string;
  // 쇼핑몰에서 읽은 색상 목록. 담을 때 서버가 채운다 (#8)
  colors?: string[];
  // 고른 사이즈 한 줄의 실측
  measurements?: OverrideMeasurement[];
  // measurements를 입력한 사이즈. 지금 고른 사이즈와 같을 때만 measurements를 쓴다
  // (사이즈만 바꿨을 때 이전 사이즈 실측이 쇼핑몰 실측표를 덮지 않게). 서버가 저장할 때 채운다
  measurementsSize?: string;
}

export interface ClosetItem {
  id: string;
  user_id: string;
  category: string;
  cutout_image_path: string;
  measurements: Record<string, number> | null;
  source: ClosetSource;
  created_at: string;
}

export interface Look {
  id: string;
  user_id: string;
  name: string;
  items: Array<{ item_id: string; category: string; layer?: number }>;
  created_at: string;
}

export interface Share {
  id: string;
  user_id: string;
  look_ids: string[];
  created_at: string;
}

export interface Vote {
  id: string;
  share_id: string;
  look_id: string;
  voter_token: string;
  created_at: string;
}