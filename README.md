# 입어봄 (가칭)

> 사기 전에, 장바구니의 옷을 이미 가진 내 옷과 함께 내 체형 마네킹에 실제 치수대로 입혀보고, 내 옷 기준으로 사이즈까지 알려주는 피팅룸

**사이트: https://ibeobom.vercel.app**

무신사·29CM에서 담은 옷을 한곳에 모아, 옷 갈아입히기 하듯 내 체형 마네킹에 쇼핑몰 구분 없이 섞어 입혀보고, 내가 가진 옷과 어울리는지와 사이즈가 맞는지 확인한 뒤 구매하러 가는 서비스입니다.

![내 체형 마네킹에 옷을 입혀 보는 AI 피팅 소개 화면](docs/images/home-ai-fitting.webp)

## 왜 "전례 없는"가

| 지금 쇼핑할 때 | 입어봄 |
|---|---|
| 쇼핑몰 가상 피팅은 그 쇼핑몰 상품만 입혀볼 수 있음 | 무신사 상의 + 29CM 바지를 같이 입혀봄 |
| 장바구니 옷이 내가 가진 옷과 어울릴지는 상상해야 함 | 장바구니 옷과 내 옷장 옷을 섞어 입혀봄 |
| AI 합성 피팅은 옷을 바꿀 때마다 생성을 기다려야 함 | 한 번 입힌 옷은 저장돼서 다시 기다리지 않고 갈아입혀 봄 (처음 한 번은 15~30초) |
| 사진만 봐서는 실제 길이와 핏을 알기 어려움 | 실측 치수대로 그려서 M과 L의 길이 차이가 그대로 보임 |
| 실측표를 보고 내 옷을 직접 재서 비교해야 함 | 잘 맞는 내 옷 기준으로 "총장 3cm 길어요"처럼 설명 |
| 쇼핑 흐름이 끊김 | 쇼핑하면서 버튼 한 번(PC) / 공유 한 번(모바일)으로 담김 |

입어봄은 이 기능들을 쇼핑몰 구분 없는 장바구니 하나에서, 사기 직전에, 한 화면으로 묶었습니다. ([D-18](docs/decisions.md))

## 주요 기능

- **장바구니 (`/cart`) · 링크 담기 (`/add`)**: 무신사·29CM 상품을 크롬 확장 프로그램이나 링크 붙여넣기로 한곳에 모아 관리합니다.
- **마네킹 설정 (`/body-profile`)**: 성별, 키, 몸무게, 체형으로 내 마네킹을 만들어 확정합니다. 내 데이터를 한 번에 지우는 메뉴도 여기 있습니다.
- **AI 피팅 (`/ai-fitting`)**: 확정한 내 마네킹에 장바구니 옷과 옷장 옷을 같이 입혀 봅니다. 옷의 크기는 실측표로 계산하고, AI는 그 자리에 옷의 생김새를 그립니다. 사이즈를 바꾸면 길이와 품이 달라집니다.
- **코디 보드 (`/fitting-room`)**: 장바구니 옷과 옷장 옷을 펼쳐 놓고 맞춰 보고, 마음에 드는 코디를 저장합니다.
- **내 기준 옷 (`/reference-garments`)**: 잘 맞는 내 옷의 치수를 넣어 두면, 코디 보드에서 추천 사이즈와 cm 차이를 알려 줍니다.
- **옷장 (`/closet`)**: 이미 가지고 있는 옷을 사진으로 등록하고, 산 옷을 장바구니에서 옮겨 옵니다.
- **MCP 서버와 Skill ([`mcp-server/`](mcp-server/README.md))**: Claude가 장바구니와 옷장을 보고 코디를 만들어 저장하거나 사이즈를 비교합니다.

## 기술 스택

| 영역 | 기술 |
|---|---|
| Frontend | Next.js (App Router), React, TypeScript, Tailwind CSS |
| Backend / Auth / DB | Supabase (PostgreSQL, Auth / Google OAuth, Storage) |
| AI | Gemini (AI 피팅), Anthropic Claude (사이즈 설명), MCP 서버, Claude Code Skill |
| Extension | Chrome Extension (Manifest V3), TypeScript |
| Deploy / CI | Vercel, GitHub Actions |

## 구성

| 폴더 | 내용 | 담당 |
|---|---|---|
| `web/` | 피팅룸 웹사이트 (Next.js, 모바일 대응, PWA) | D |
| `extension/` | 크롬 확장 프로그램 (담기 버튼, 장바구니 가져오기, 사이드 패널) | A |
| `fitting/` | 피팅룸 계산 (마네킹, 옷 겹치기, 단독컷 고르기, 배경 지우기) | B |
| `server/parser/`, `server/cart/` | 상품 정보 읽기, 장바구니에 담는 규칙 | A |
| `server/size/` | 실측표 정규화, cm → 화면 크기 변환, 사이즈 비교·설명 | C |
| `mcp-server/` | AI 스타일리스트용 MCP 서버 | A |
| `shared/` | 공통 타입 (상품, 실측표 등) | 공통 |
| `.claude/skills/` | 개발하면서 쓰는 스킬(리뷰, 배포 확인, 옷 그림 검사, 실측표 확인, 도전 기록)과 코디 추천 스킬 | 공통 |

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

설치 없이 써 보려면 https://ibeobom.vercel.app 을 열고 Google로 로그인하면 됩니다. 아래는 내 컴퓨터에서 직접 실행하는 방법입니다. Node.js 22.18 이상이 필요합니다.

### 1. 저장소 받기

```bash
git clone https://github.com/jeong93920/ibeobom.git
cd ibeobom
npm ci
cp .env.example web/.env.local
```

### 2. Supabase 준비

로그인과 데이터 저장에 Supabase를 씁니다. 무료 요금제로 됩니다.

1. https://supabase.com 에서 새 프로젝트를 만듭니다.
2. SQL Editor에 [`web/schema.sql`](web/schema.sql) 내용을 붙여 넣고 한 번 실행합니다. 필요한 표와 접근 규칙이 모두 만들어집니다. (`web/migrations/`는 예전에 만든 DB를 고칠 때만 쓰므로 실행하지 않아도 됩니다)
   이어서 아래 한 줄도 실행합니다. 새로 만든 프로젝트는 설정에 따라 표가 API에 열려 있지 않아서, 빠뜨리면 로그인한 뒤 `permission denied for table` 오류가 날 수 있습니다. 모든 표에 본인 데이터만 보이는 규칙(RLS)이 걸려 있어서 남의 데이터가 열리지는 않습니다.
   ```sql
   grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
   ```
3. Storage에서 이름이 `closet-images`인 **비공개(Private)** 버킷을 만듭니다. 직접 올린 옷 사진이 저장됩니다. AI 피팅 그림을 저장하는 `fitting` 버킷은 처음 쓸 때 저절로 만들어집니다.
4. Google 로그인을 켭니다.
   - Google Cloud의 API 및 서비스 → 사용자 인증 정보에서 OAuth 클라이언트 ID(웹 애플리케이션)를 만들고, 승인된 리디렉션 URI에 `https://프로젝트ID.supabase.co/auth/v1/callback`을 넣습니다.
   - Supabase의 Authentication → Providers → Google을 켜고, 만든 클라이언트 ID와 비밀번호를 넣습니다.
   - Authentication → URL Configuration의 Redirect URLs에 `http://localhost:3000/auth/callback`을 더합니다.

### 3. 환경 변수

`web/.env.local`을 열어 값을 채웁니다. Supabase 값은 프로젝트의 Settings → API에 있습니다.

| 변수명 | 용도 | 필요 여부 |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase 프로젝트 주소 | 필수 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase 익명 키 | 필수 |
| `SUPABASE_SERVICE_ROLE_KEY` | 서버 전용 키. 모든 데이터를 볼 수 있어서 공개하면 안 됨 | 필수 |
| `GEMINI_API_KEY` | AI 피팅용 Google AI Studio 키. 옷 한 벌에 약 55원 | AI 피팅을 쓸 때 |
| `ANTHROPIC_API_KEY` | 사이즈 설명을 AI 문장으로 만들 때 | 선택. 없으면 정해 둔 문장으로 설명 |
| `ANTHROPIC_MODEL` | 사이즈 설명에 쓸 Claude 모델 | 선택. 비우면 기본 모델 |

`GCP_`로 시작하는 값은 배포한 사이트에서만 쓰므로 비워 둡니다. ([배포하기](docs/deploy.md))

### 4. 웹사이트 실행

```bash
npm run dev --workspace web
```

http://localhost:3000 을 열고 Google로 로그인합니다. 옷을 담고(`/add`), 마네킹을 확정한 뒤(`/body-profile`), AI 피팅(`/ai-fitting`)에서 옷을 누르면 입혀집니다.

### 5. 확장 프로그램 설치

```bash
cd extension
npm install
npm run build
```

크롬 → `chrome://extensions` → 오른쪽 위 "개발자 모드" 켜기 → "압축해제된 확장 프로그램 로드" → `extension/` 폴더(`manifest.json`이 있는 폴더) 선택. 무신사·29CM 상품 페이지 왼쪽 아래에 "피팅룸에 담기" 버튼이 생깁니다. 확장 프로그램은 배포한 사이트(https://ibeobom.vercel.app)로 담으니, 같은 크롬에서 그 사이트에 로그인되어 있어야 합니다. 내 컴퓨터에서 켠 서버로 담으려면 [배포하기](docs/deploy.md) 3번을 봅니다. [자세한 설치와 쓰는 법](docs/extension.md)

![상품 페이지의 "피팅룸에 담기" 버튼과 사이드 패널](docs/images/extension/product-page.webp)

### 6. 테스트

저장소 맨 위 폴더에서 실행합니다. PR을 올리면 GitHub Actions가 같은 검사를 자동으로 돌립니다.

```bash
npm run lint --workspace web
npm run test:web
npm run test:shared
npm run test:parser
npm run test:cart
npm run test:size
npm run build --workspace web
```

`fitting/`, `extension/`, `mcp-server/`는 각 폴더에서 `npm test`로 돌립니다. `extension/`과 `mcp-server/`는 먼저 `npm ci`가 필요합니다.

Claude에 연결하는 방법은 [MCP 서버 안내](mcp-server/README.md)에, 배포하는 방법은 [배포하기](docs/deploy.md)에 있습니다.

## 일정

| 날짜 | 내용 |
|---|---|
| 12/20(일) 23:59 | 코드 제출 마감. 12/21 0시부터 기능 코드 커밋 금지 |
| 12/21 ~ 12/22 | README, 발표 자료만 수정 |
| 12/23(수) | 발표 |

## 디자인 출처

- UI 키트: Open Fashion - Free eCommerce UI Kit (Figma Community)