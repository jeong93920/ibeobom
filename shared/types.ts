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
  category: string;
  cutout_image_path: string | null;
  options: string[];
  size_table: Record<string, Record<string, number>> | null;
  info_status: 'pending' | 'ready';
  updated_at: string;
}

export interface CartItem {
  id: string;
  user_id: string;
  product_id: string;
  selected_size: string;
  status: CartStatus;
  created_at: string;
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