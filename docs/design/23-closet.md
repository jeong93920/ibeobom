# #23 내 옷장 설계 (F-25)

- 작성: hyeeun / 2026-12-15
- 관련: #23, #22 내 옷장과 같이 입혀보기(B), #15 기준 옷(C), #20 내 정보 삭제

## 옷장에 들어오는 두 가지 길

| | 산 옷 | 직접 올린 옷 |
|---|---|---|
| 어떻게 | 장바구니에서 "샀어요" | 옷장에서 사진 올리기 |
| 저장 | `cart_items.status = 'closet'` | `closet_items` + 비공개 버킷 `closet-images` |
| 실측 | 쇼핑몰 실측표와 고른 사이즈를 그대로 씀 | 선택 입력. 안 넣으면 종류별 기본 크기로 그림 (B) |

산 옷을 `closet_items`로 복사하지 않는다. 복사하면 상품 이름, 실측표, "정보 채우기"로 고친 값이 빠지고, 잘못 눌렀을 때 되돌리기도 어렵다. DB 구조는 바꾸지 않는다.

## 사진 올리기

1. 브라우저에서 긴 쪽 1000px 이하로 줄이고 `@ibeobom/fitting`의 `removeSolidBackground`로 배경을 지운다.
2. 결과를 보여 주고, 지우는 세기를 바꾸거나 배경을 그대로 둘 수 있게 한다. 단색 배경만 지울 수 있어서 바닥이나 침대 위 사진은 잘 안 될 수 있다.
3. 종류(상의, 하의, 아우터)와 실측(선택)을 고르고 저장한다.

캔버스로 새로 그린 PNG만 올리므로 원본 사진의 촬영 위치 같은 정보는 서버에 가지 않는다.

## 사진을 비공개로 지키기 (F-61)

- 파일은 `closet-images` 버킷의 `{user_id}/{옷 id}.png`에 둔다. #20 내 정보 삭제가 이 폴더를 통째로 지운다.
- 화면에는 10분만 쓸 수 있는 링크로 보여 준다.
- 사용자는 자기 `closet_items` 행을 직접 고칠 수 있다(RLS). 경로를 남의 사진으로 바꿔도 링크가 나오지 않게, 링크를 만들거나 지우기 전에 경로가 자기 폴더인지 확인한다.

## API

`GET /api/closet`: 피팅룸(#22)과 MCP(#30)도 이 응답을 쓴다.

```ts
{ items: Array<{
  id: string;                 // 산 옷은 cart_items.id, 올린 옷은 closet_items.id
  source: 'purchased' | 'uploaded';
  category: 'top' | 'bottom' | 'outer' | 'other';
  name: string;
  brand: string | null;
  image_url: string | null;   // 올린 옷은 10분짜리 링크
  selected_size: string | null;
  size_table: RawSizeTable | null;              // 산 옷
  measurements: Record<string, number> | null;  // 올린 옷 (cm, 너비는 단면. shared/size-types.ts와 같은 이름)
  created_at: string;
}> }
```

- `POST /api/closet`: `multipart/form-data`. `photo`(PNG, 4MB까지), `category`, `measurements`(JSON, 선택)
- `DELETE /api/closet/:id`: 올린 옷과 사진 삭제
- 산 옷을 장바구니로 되돌리거나 지울 때는 이미 있는 `PATCH /api/cart/:id`를 쓴다.

## 다음에 할 것

- 옷장 옷을 기준 옷으로 지정: 기준 옷 API(#68)가 머지된 뒤
