-- #15: 사용자별 기준 옷 중복 등록 방지
--
-- 적용 전 중복 데이터 확인:
-- select user_id, category, count(*) as duplicate_count
-- from public.reference_garments
-- group by user_id, category
-- having count(*) > 1;
--
-- 중복 데이터는 담당자와 협의 후 정리한다.

alter table public.reference_garments
  add constraint reference_garments_user_id_category_key
  unique (user_id, category);
