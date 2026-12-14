-- 이미 schema.sql로 DB를 만든 경우에만 Supabase SQL Editor에서 한 번 실행합니다.
-- products에 "정보 대기 중"(pending) 상태를 추가합니다. (#7)
alter table public.products
  add column if not exists info_status text not null default 'ready'
  check (info_status in ('pending', 'ready'));
