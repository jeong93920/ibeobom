-- 이미 schema.sql로 DB를 만든 경우에만 Supabase SQL Editor에서 한 번 실행합니다.
-- 담기 실패 대비(#27): 어디서 얼마나 실패하는지 남깁니다.
-- 원래 링크는 저장하지 않습니다 (공유 링크에 공유한 사람 아이디가 들어 있음, #3). 쇼핑몰과 상품 번호만.
create table if not exists public.import_failures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete set null,
  shop text not null,
  shop_product_id text,
  stage text not null check (stage in ('link', 'extension', 'server_fetch', 'cutout', 'normalize')),
  reason text not null,
  created_at timestamptz default now()
);
-- 정책 없음: 서버(service role)만 씁니다. 사용자는 읽거나 쓸 수 없습니다.
alter table public.import_failures enable row level security;
