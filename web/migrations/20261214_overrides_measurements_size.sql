-- #27 리뷰: 직접 넣은 실측에 "어느 사이즈 것인지"(measurementsSize)를 같이 저장한다.
-- 그 전에 저장된 실측은 저장할 때의 사이즈(selected_size) 것으로 채운다.
-- 데이터만 바꾸고 테이블 구조는 그대로다. 여러 번 실행해도 결과가 같다.
update public.cart_items
set overrides = overrides || jsonb_build_object('measurementsSize', selected_size)
where overrides ? 'measurements'
  and not overrides ? 'measurementsSize';
