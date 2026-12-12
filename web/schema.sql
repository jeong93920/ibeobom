-- 1. 사용자 테이블 (Supabase Auth 가입 시 자동 동기화)
create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  name text,
  created_at timestamptz default now()
);

create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.users (id, name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.email));
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. 키·체형 프로필
create table public.body_profiles (
  user_id uuid primary key references public.users(id) on delete cascade,
  height numeric not null,
  weight numeric not null,
  body_type text not null,
  detail_measurements jsonb,
  updated_at timestamptz default now()
);

-- 3. 내 기준 옷
create table public.reference_garments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  category text not null check (category in ('top', 'bottom')),
  measurements jsonb not null,
  source text not null default 'manual',
  created_at timestamptz default now()
);

-- 4. 수집된 쇼핑몰 상품
create table public.products (
  id uuid primary key default gen_random_uuid(),
  shop text not null check (shop in ('musinsa', '29cm')),
  shop_product_id text not null,
  url text not null,
  name text not null,
  brand text not null,
  price integer not null,
  images jsonb not null default '[]'::jsonb,
  category text not null,
  cutout_image_path text,
  options jsonb not null default '[]'::jsonb,
  size_table jsonb,
  updated_at timestamptz default now(),
  unique (shop, shop_product_id)
);

-- 5. 통합 장바구니
create table public.cart_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  selected_size text not null,
  status text not null default 'cart' check (status in ('cart', 'closet', 'deleted')),
  created_at timestamptz default now()
);

-- 6. 내 옷장
create table public.closet_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  category text not null,
  cutout_image_path text not null,
  measurements jsonb,
  source text not null check (source in ('purchased', 'uploaded')),
  created_at timestamptz default now()
);

-- 7. 저장된 코디
create table public.looks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  name text not null,
  items jsonb not null default '[]'::jsonb,
  created_at timestamptz default now()
);

-- 8. 친구 투표 공유 (P2 대비)
create table public.shares (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  look_ids jsonb not null default '[]'::jsonb,
  created_at timestamptz default now()
);

create table public.votes (
  id uuid primary key default gen_random_uuid(),
  share_id uuid not null references public.shares(id) on delete cascade,
  look_id uuid not null,
  voter_token text not null,
  created_at timestamptz default now()
);