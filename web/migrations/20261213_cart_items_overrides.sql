-- 이미 schema.sql로 DB를 만든 경우에만 Supabase SQL Editor에서 한 번 실행합니다.
-- 담기 실패 대비(#27): 사용자가 "정보 채우기"로 고친 값을 장바구니 항목에 따로 저장합니다.
-- products는 모든 사용자가 같이 쓰기 때문에 고친 값은 이 사용자의 장바구니에만 적용됩니다.
alter table public.cart_items
  add column if not exists overrides jsonb not null default '{}'::jsonb;
