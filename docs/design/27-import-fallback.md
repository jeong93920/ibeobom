# #27 담기 실패 대비 설계 (F-15)

- 작성: hyeeun (A) / 2026-12-13
- 관련: #27, #59 담기 API, #52 단독컷 고르기(B), #48 실측표 정규화(C), #18 장바구니 화면(D), 12/14 회의 D-22(입혀보기 AI 렌더)
- 상태: 초안. jwa, JInsoo, sehun 확인 후 확정

## 0. 범위를 둘로 나눈 이유

- 12/14 회의에서 D-22(AI 렌더, #55 B안)가 정해지면 착용컷만 있는 상품도 AI가 옷만 뽑아 입힌다. 그러면 "단독컷이 없어서 사용자가 사진을 올린다"는 경우가 거의 사라진다.
- M2는 12/15~12/17, 기능 동결은 12/18이라 시간이 3일뿐이다.

그래서 **회의 결과와 상관없이 필요한 것**만 먼저 만들고, 사진 올리기는 회의 후에 정한다.

| 단계 | 내용 | 시점 |
|---|---|---|
| 1단계 (지금) | 공통 함수 `effectiveItem`, `overrides` 저장, 저장 API, "정보 채우기" 페이지 (이름·종류·사이즈·실측 입력, 상품 이미지 중에서 고르기), 실패 기록 | 12/13~12/15 |
| 2단계 (회의 후) | 사진 올리기 (저장소, 배경 지우기) | AI 렌더를 안 쓰거나, AI 렌더도 실패하는 경우가 있을 때만 |

## 1. 언제 "정보 채우기"가 필요한가

12/13까지 실제로 확인한 실패 경우입니다.

| 경우 | 무엇이 비나 | 확인한 곳 |
|---|---|---|
| 모바일에서 무신사 링크로 담음 | 이름·이미지·사이즈·실측표 전부 (`info_status: 'pending'`) | #3, #59 |
| 29CM 서버 읽기 실패 (점검, 차단, 화면 변경) | 전부 (`pending`) | #61 |
| 29CM 컬러+사이즈 옵션 상품 | 사이즈 목록 (`options: []`) | #61 |
| 29CM 실측표가 상세 이미지 | 실측표 (`size_table: null`) | #3, #61 |
| 실측표 항목명이 낯섦 (`기장` 등) | 정규화 실패 | #48 리뷰 |
| 상품 이미지가 전부 착용컷, 또는 밝은 옷 + 밝은 배경 | 입힐 이미지 (`pickFlatLay` → `null`) | #52 리뷰. D-22 결과에 따라 달라짐 |

무신사 "정보 대기 중" 상품은 PC 확장 프로그램으로 같은 상품을 다시 담으면 자동으로 채워진다(#60). 정보 채우기 페이지에도 이 방법을 먼저 안내한다.

## 2. 사용자가 채운 값은 "내 장바구니 항목"에만 저장

`products`는 모든 사용자가 같이 쓰는 표라서, 사용자가 채운 값은 `cart_items`에 따로 둔다.

```sql
alter table public.cart_items
  add column if not exists overrides jsonb not null default '{}'::jsonb;
```

```ts
// shared/types.ts에 추가
interface CartItemOverrides {
  name?: string;                    // 정보 대기 중 상품의 이름
  category?: 'top' | 'bottom' | 'outer';
  imageUrl?: string;                // 상품 이미지 중 사용자가 고른 것 (products.images 안의 값만)
  measurements?: { name: string; value: number; basis?: 'flat' | 'circumference' }[];  // 고른 사이즈의 실측
}
```

- 사이즈는 이미 있는 `cart_items.selected_size`를 고친다 (사이즈 목록이 비었으면 직접 입력).
- 실측은 **고른 사이즈 한 줄만** 받는다. S~XL 전부를 입력하라고 하면 아무도 안 한다.
- `measurements`는 #48 `normalizeSizeTable` 입력의 `rows[].measurements`와 같은 모양이다.

생각해 본 다른 방법: 이름·종류처럼 누가 채워도 같은 값은 `products`에 저장해 모두가 같이 쓰는 방법. 다른 사람에게 도움이 되지만, 잘못 입력한 값이 퍼지고 되돌리기 어렵다. 지금 일정에서는 전부 내 장바구니 항목에만 두는 쪽이 단순하고 안전해서 이 방법을 고른다.

### 실제로 쓸 값 고르기 (B, C, D 공통)

화면과 피팅룸이 각자 "고친 값이 있으면 그걸, 없으면 상품 값"을 계산하면 어긋나기 쉬워서 함수 하나로 모은다.

```ts
// shared/effective-item.ts (A)
effectiveItem(cartItem, product) → {
  name, category, image, selectedSize,
  sizeTable,          // overrides.measurements가 있으면 그 한 줄짜리 표, 없으면 product.size_table
  needsFix: string[]  // 비어 있는 것 목록. "정보 채우기" 버튼을 띄울지, 무엇을 안내할지에 씀
}
```

## 3. 화면: "정보 채우기" 페이지 하나 (A)

부품을 만들어 여러 화면에 붙이게 하면 다른 사람 일정에 따라 기능이 화면에 안 나올 수 있다. 그래서 **페이지 하나를 통째로 만들고, 다른 화면은 링크만 건다.**

- 주소: `/cart/[id]/fix`
- 장바구니 카드(D, #18)와 피팅룸(B)은 `needsFix`가 비어 있지 않으면 이 주소로 가는 "정보 채우기" 링크만 단다
- 페이지 내용
  1. 상품 이름, 종류 (정보 대기 중일 때만)
  2. 입힐 이미지: 상품 이미지 중에서 고르기
  3. 사이즈: 목록이 있으면 고르기, 없으면 직접 입력
  4. 실측 (고른 사이즈 한 줄): 종류별 C의 표준 항목만
     - 상의·아우터: 총장(필수), 어깨너비, 가슴단면, 소매길이
     - 하의: 총장(필수), 허리단면, 엉덩이단면, 허벅지단면, 밑위, 밑단단면
     - 입력칸 이름에 "단면"을 붙여 두면 `basis`를 따로 묻지 않아도 됨
  5. 저장하면 원래 화면으로 돌아감

## 4. API (A)

### `PUT /api/cart/:id/overrides`

- 로그인한 사용자 본인 항목만 (RLS + `user_id` 확인)
- 본문: `CartItemOverrides` + `selectedSize?`
- 검사
  - `imageUrl`은 그 상품의 `products.images` 안에 있는 값만 (아무 주소나 받지 않음, #59와 같은 이유)
  - 실측값은 0보다 크고 300cm 이하, 항목 20개 이하
- 응답: 바뀐 `cart_item` + `effectiveItem` 결과

`PATCH /api/cart/:id`(사이즈 변경, 옷장 이동, 삭제)는 jwa(#18) 담당이라 건드리지 않고 경로를 나눴다.

## 5. 실패 기록 (완료 조건 3)

```sql
create table public.import_failures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete set null,
  shop text not null,
  shop_product_id text,
  stage text not null check (stage in ('link', 'extension', 'server_fetch', 'cutout', 'normalize')),
  reason text not null,
  created_at timestamptz default now()
);
alter table public.import_failures enable row level security;
-- 정책 없음: 서버(service role)만 씀. 사용자는 못 읽음
```

- 담기 API가 "정보 대기 중"으로 담을 때, 확장 프로그램이 화면을 못 읽었을 때(`readError`를 같이 보냄) 기록
- 원래 링크는 저장하지 않는다 (공유 링크에 공유한 사람 아이디가 들어 있음, #3). 쇼핑몰과 상품 번호만
- 발표 때 "어디서 얼마나 실패했나"를 보여 줄 수 있다

## 6. 2단계 후보: 사진 올리기 (12/14 회의 후 결정)

AI 렌더를 쓰지 않거나, 써도 실패하는 경우가 있을 때만 만든다.

- 브라우저에서 Supabase Storage에 바로 올림 (로그인 세션 사용)
- 경로: `{user_id}/{cart_item_id}.jpg`, 긴 변 1200px로 줄여서
- 버킷: 지금 있는 비공개 버킷 `closet-images`를 같이 쓸지, 새로 만들지 jwa와 정함
- `closet-images`를 같이 쓰면 하위 폴더를 만들지 않는다. 내 정보 삭제(#20)가 `{user_id}/` 바로 아래 파일만 지우고, 하위 폴더가 있으면 실패로 끝난다
- `overrides.imagePath`에 경로 저장 (`{user_id}/`로 시작하는 경로만 받음)
- 배경 지우기는 B의 `removeSolidBackground`를 쓸지 B가 정함

## 7. 할 일 순서 (A, 1단계)

- [x] `shared/effective-item.ts` + 테스트
- [x] `overrides` 컬럼, `import_failures` 표 마이그레이션 파일 (`web/migrations/`). jwa 승인 12/13, DB 실행 대기
- [x] `PUT /api/cart/:id/overrides` + 검사 함수 테스트 (`server/cart/overrides.ts`)
- [x] `/cart/[id]/fix` 페이지 (실측 입력칸: `shared/fix-fields.ts`)
- [x] 담기 API에 실패 기록 추가 (`server/parser/failures.ts`). 담기는 됐지만 빠진 정보(사이즈 목록, 실측표, 이미지, 종류)도 남김
- [x] 확장 프로그램 "링크만 담기"에 `readError` 같이 보내기
- [ ] DB 실행 후 로그인 상태로 저장·기록 확인

## 8. 정해야 할 것

- [x] jwa: `overrides` 컬럼과 `import_failures` 표 추가 승인 (12/13). 장바구니 카드에 "정보 채우기" 링크 달기로 함
- [ ] JInsoo: 피팅룸에 "정보 채우기" 링크 달기. D-22가 정해지면 사진 올리기(2단계)가 필요한지
- [ ] sehun: 한 줄짜리 실측표(고른 사이즈만)로 `normalizeSizeTable`을 불러도 되는지
