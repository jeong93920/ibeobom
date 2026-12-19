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
  created_at timestamptz default now(),
  constraint reference_garments_user_id_category_key
    unique (user_id, category)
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
  -- pending: 링크만 받아 상품 번호만 아는 상태(정보 대기 중), ready: 이름·이미지·실측표까지 있음
  info_status text not null default 'ready' check (info_status in ('pending', 'ready')),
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
  -- 사용자가 "정보 채우기"로 고친 값 (#27, shared/types.ts CartItemOverrides)
  overrides jsonb not null default '{}'::jsonb,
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

-- 9. 담기 실패 기록 (#27). 서버(service role)만 쓰고 사용자는 못 읽음 (정책 없이 RLS만 켬)
create table public.import_failures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete set null,
  shop text not null,
  shop_product_id text,
  stage text not null check (stage in ('link', 'extension', 'server_fetch', 'cutout', 'normalize')),
  reason text not null,
  created_at timestamptz default now()
);

-- RLS: 본인 데이터만 보고 고칠 수 있게
alter table public.users enable row level security;
alter table public.body_profiles enable row level security;
alter table public.reference_garments enable row level security;
alter table public.products enable row level security;
alter table public.cart_items enable row level security;
alter table public.closet_items enable row level security;
alter table public.looks enable row level security;
alter table public.shares enable row level security;
alter table public.votes enable row level security;
alter table public.import_failures enable row level security;

create policy "본인만" on public.users for all using (auth.uid() = id) with check (auth.uid() = id);
create policy "본인만" on public.body_profiles for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "본인만" on public.reference_garments for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "본인만" on public.cart_items for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "본인만" on public.closet_items for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "본인만" on public.looks for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "본인만" on public.shares for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 상품 정보는 로그인한 사람은 읽기만. 넣고 고치는 건 서버(service role 키)에서만
create policy "로그인하면 읽기" on public.products for select to authenticated using (true);
-- votes는 P2라 정책 없이 RLS만 켜 둠 (서버에서만 접근)