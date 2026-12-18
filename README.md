# 입어봄 (가칭)

> 사기 전에, 장바구니의 옷을 이미 가진 내 옷과 함께 내 체형 마네킹에 실제 치수대로 입혀보고, 내 옷 기준으로 사이즈까지 알려주는 피팅룸

무신사·29CM에서 담은 옷을 한곳에 모아, 옷 갈아입히기 하듯 내 체형 마네킹에 쇼핑몰 구분 없이 섞어 입혀보고, 내가 가진 옷과 어울리는지와 사이즈가 맞는지 확인한 뒤 구매하러 가는 서비스입니다.

## 왜 "전례 없는"가

| 지금 쇼핑할 때 | 입어봄 |
|---|---|
| 쇼핑몰 가상 피팅은 그 쇼핑몰 상품만 입혀볼 수 있음 | 무신사 상의 + 29CM 바지를 같이 입혀봄 |
| 장바구니 옷이 내가 가진 옷과 어울릴지는 상상해야 함 | 장바구니 옷과 내 옷장 옷을 섞어 입혀봄 |
| AI 합성 피팅은 옷을 바꿀 때마다 생성을 기다려야 함 | 옷 갈아입히기처럼 누르는 즉시 바뀜 |
| 사진만 봐서는 실제 길이와 핏을 알기 어려움 | 실측 치수대로 그려서 M과 L의 길이 차이가 그대로 보임 |
| 실측표를 보고 내 옷을 직접 재서 비교해야 함 | 잘 맞는 내 옷 기준으로 "총장 3cm 길어요"처럼 설명 |
| 쇼핑 흐름이 끊김 | 쇼핑하면서 버튼 한 번(PC) / 공유 한 번(모바일)으로 담김 |

입어봄은 이 기능들을 쇼핑몰 구분 없는 장바구니 하나에서, 사기 직전에, 한 화면으로 묶었습니다. ([D-18](docs/decisions.md))

## 구성

| 폴더 | 내용 | 담당 |
|---|---|---|
| `web/` | 피팅룸 웹사이트 (Next.js, 모바일 대응, PWA) | D |
| `extension/` | 크롬 확장 프로그램 (담기 버튼, 장바구니 가져오기, 사이드 패널) | A |
| `fitting/` | 피팅룸 (마네킹, 옷 겹치기, 코디 조합) | B |
| `server/image/` | 옷 이미지 처리 (단독컷 고르기, 배경 제거) | B |
| `server/size/` | 실측표 정규화, cm → 화면 크기 변환, 사이즈 비교·설명 | C |
| `mcp-server/` | AI 스타일리스트용 MCP 서버 | C |
| `shared/` | 공통 타입 (상품, 실측표 등) | 공통 |

> 각 폴더는 담당자가 직접 만들어 커밋합니다. 개인 평가에 GitHub 기여도가 반영되기 때문입니다.

## 문서

- [기능 명세서](docs/SPEC.md)
- [역할과 일정](docs/PLAN.md)
- [사람별 할 일](docs/roles/README.md)
- [협업 규칙](CONTRIBUTING.md)
- [그라운드 룰](docs/ground-rules.md)
- [의사결정 기록](docs/decisions.md)
- [회의록](docs/meetings/)
- [데일리 스탠드업](docs/standup.md)
- [주간 회고](docs/retro.md)
- [도전과 해결 기록](docs/challenges.md)
- [발표 준비 체크리스트](docs/presentation.md)

## 실행 방법

> 개발이 진행되면서 채웁니다. 채점 기준이 "README만 보고 실행할 수 있는지"이므로 마감 전에 반드시 완성합니다. (README는 12/21 이후에도 수정 가능)

1. 웹사이트 실행 (Node.js 22.18 이상)
   ```bash
   npm ci
   cp .env.example web/.env.local
   npm run dev --workspace web
   ```
   `web/.env.local`에 환경 변수를 채운 뒤 실행하고 http://localhost:3000 을 엽니다.
2. 확장 프로그램 설치 ([자세한 설치와 쓰는 법, 스크린샷](docs/extension.md))
   ```bash
   cd extension
   npm install
   npm run build
   ```
   크롬 → `chrome://extensions` → 오른쪽 위 "개발자 모드" 켜기 → "압축해제된 확장 프로그램 로드" → `extension/` 폴더(`manifest.json`이 있는 폴더) 선택. 무신사·29CM 상품 페이지 왼쪽 아래에 "피팅룸에 담기" 버튼이 생깁니다. 확장 프로그램은 배포한 사이트(https://ibeobom.vercel.app)로 담으니, 같은 크롬에서 그 사이트에 로그인되어 있어야 합니다. 내 컴퓨터에서 켠 서버로 담으려면 [배포하기](docs/deploy.md) 3번을 봅니다.

   ![상품 페이지의 "피팅룸에 담기" 버튼과 사이드 패널](docs/images/extension/product-page.webp)
3. 환경 변수: Supabase 프로젝트의 Settings → API에서 확인합니다.
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`: 로그인과 DB 연결
   - `SUPABASE_SERVICE_ROLE_KEY`: 서버 전용. 공개하면 안 됩니다.
4. 배포: [배포하기](docs/deploy.md)

## 일정

| 날짜 | 내용 |
|---|---|
| 12/20(일) 23:59 | 코드 제출 마감. 12/21 0시부터 기능 코드 커밋 금지 |
| 12/21 ~ 12/22 | README, 발표 자료만 수정 |
| 12/23(수) | 발표 |

## 디자인 출처

- UI 키트: Open Fashion - Free eCommerce UI Kit (Figma Community, https://www.figma.com/community/file/복사한주소)