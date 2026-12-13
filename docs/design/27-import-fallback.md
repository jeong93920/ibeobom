# #27 담기 실패 대비 설계 (F-15)

- 작성: hyeen (A) / 2026-12-13
- 관련: #27, #59 담기 API, #52 단독컷 고르기(B), #48 실측표 정규화(C), #18 장바구니 화면(D)
- 상태: 초안. jwa, JInsoo 확인 후 확정

## 1. 언제 "직접 채우기"가 필요한가

12/13까지 실제로 확인한 실패 경우입니다.

| 경우 | 무엇이 비나 | 확인한 곳 |
|---|---|---|
| 모바일에서 무신사 링크로 담음 | 이름·이미지·사이즈·실측표 전부 (`info_status: 'pending'`) | #3, #59 |
| 29CM 서버 읽기 실패 (점검, 차단, 화면 변경) | 전부 (`pending`) | #61 |
| 29CM 컬러+사이즈 옵션 상품 | 사이즈 목록 (`options: []`) | #61 |
| 29CM 실측표가 상세 이미지 | 실측표 (`size_table: null`) | #3, #61 |
| 상품 이미지가 전부 착용컷, 또는 밝은 옷 + 밝은 배경 | 입힐 이미지 (`pickFlatLay` → `null`) | #52 리뷰 |
| 실측표 항목명이 낯섦 (`기장` 등) | 정규화 실패 | #48 리뷰 |

화면에는 위 중 하나라도 해당하면 장바구니 카드에 **"정보 채우기"** 버튼을 보여 줍니다.

## 2. 핵심 결정: 사용자가 채운 값은 "내 장바구니 항목"에만 저장

`products`는 모든 사용자가 같이 쓰는 표입니다. 한 사용자가 올린 사진이나 입력한 실측이 같은 상품을 담은 다른 사람에게 보이면 안 됩니다 (사진은 개인 정보일 수 있고, 잘못 입력한 값이 퍼짐).

그래서 `cart_items`에 사용자가 고친 값을 따로 둡니다.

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
  imagePath?: string;               // 사용자가 올린 사진의 저장소 경로
  measurements?: { name: string; value: number; basis?: 'flat' | 'circumference' }[];  // 고른 사이즈의 실측
}
```

- 사이즈는 이미 `cart_items.selected_size`가 있으니 그걸 고칩니다 (사이즈 목록이 비었으면 직접 입력).
- 실측은 "고른 사이즈 한 줄"만 받습니다. 사용자에게 S~XL 전부를 입력하라고 하면 아무도 안 합니다.
- `measurements`는 #48 `normalizeSizeTable` 입력의 `rows[].measurements`와 같은 모양이라 그대로 넘길 수 있습니다.

### 실제로 쓸 값 고르기 (B, C, D 공통)

화면과 피팅룸이 각자 "고친 값이 있으면 그걸, 없으면 상품 값"을 계산하면 어긋나기 쉬워서 함수 하나로 모읍니다.

```ts
// shared/effective-item.ts (A가 만듦)
effectiveItem(cartItem, product) → {
  name, category, image, selectedSize,
  sizeTable,       // overrides.measurements가 있으면 그 한 줄짜리 표, 없으면 product.size_table
  needsFix: string[]  // 비어 있는 것 목록. 화면에서 "정보 채우기" 버튼과 안내 문구에 씀
}
```

## 3. API (A 담당)

### `PUT /api/cart/:id/overrides`

- 로그인한 사용자 본인 항목만 (RLS + `user_id` 확인)
- 본문: `CartItemOverrides` + `selectedSize?`
- 검사
  - `imageUrl`은 그 상품의 `products.images` 안에 있는 값만 (아무 주소나 받지 않음, #59와 같은 이유)
  - `imagePath`는 `{user_id}/`로 시작하는 경로만
  - 실측값은 0보다 크고 300cm 이하, 항목 20개 이하
- 응답: 바뀐 `cart_item` + `effectiveItem` 결과

`PATCH /api/cart/:id`(사이즈 변경, 옷장 이동, 삭제)는 jwa(#18) 담당이라 건드리지 않고 경로를 나눴습니다.

### 사진 올리기

- 브라우저에서 Supabase Storage에 바로 올림 (서버를 거치지 않음, 로그인 세션 사용)
- 경로: `{user_id}/cart/{cart_item_id}.jpg`, 올리기 전에 긴 변 1200px로 줄임
- **버킷: 지금 있는 `closet-images`(비공개)를 같이 쓸지, 새로 만들지 jwa와 정하기**
- 배경 지우기는 B의 `removeSolidBackground`를 그대로 씀 (B가 정함)

## 4. 실패 기록 (완료 조건 3)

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
- 원래 링크는 저장하지 않음 (공유 링크에 공유한 사람 아이디가 들어 있음, #3). 쇼핑몰과 상품 번호만
- 발표 때 "어디서 얼마나 실패했나"를 보여 줄 수 있음

## 5. 화면 (만드는 사람 나눔)

| 부분 | 담당 |
|---|---|
| "정보 채우기" 입력 부품 `<FixItemPanel cartItem product onSaved />` (이미지 고르기·올리기, 종류, 사이즈, 실측 입력) | A |
| 장바구니 카드에 "정보 채우기" 버튼 달기 | D (#18) |
| 피팅룸에서 단독컷이 없을 때 이 부품 열기 | B |

실측 입력칸은 종류별로 C의 표준 항목만 보여 줍니다.

- 상의·아우터: 총장(필수), 어깨너비, 가슴단면, 소매길이
- 하의: 총장(필수), 허리단면, 엉덩이단면, 허벅지단면, 밑위, 밑단단면

입력칸 이름에 "단면"을 붙여 두면 `basis`를 따로 묻지 않아도 됩니다.

## 6. 할 일 순서 (A)

1. `shared/effective-item.ts` + 테스트
2. `overrides` 컬럼, `import_failures` 표 마이그레이션 (jwa 확인 후 실행)
3. `PUT /api/cart/:id/overrides` + 테스트
4. 담기 API에 실패 기록 추가
5. `<FixItemPanel>` 부품
6. 확장 프로그램 "링크만 담기"에 `readError` 같이 보내기

## 7. 정해야 할 것

- [ ] jwa: `overrides` 컬럼과 `import_failures` 표 추가해도 되는지, 사진 버킷
- [ ] JInsoo: 사용자가 올린 사진도 `removeSolidBackground`를 거칠지, 그대로 쓸지
- [ ] sehun: 한 줄짜리 실측표(고른 사이즈만)로 `normalizeSizeTable`을 불러도 되는지
