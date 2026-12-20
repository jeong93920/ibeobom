# 입어봄 디자인 토큰

모바일(390px)과 크롬 확장 프로그램 사이드 패널(360px)을 기준으로 한 공통 UI 규칙입니다.

## 1. 색상 (Color)

| 용도 | 토큰명 | 값 | 비고 |
| :--- | :--- | :--- | :--- |
| Primary | `--color-primary` | `#111111` | 주요 버튼, 활성 탭 |
| Primary Hover | `--color-primary-hover` | `#2B2B2B` | 버튼 호버 |
| Background | `--color-bg` | `#FFFFFF` | 기본 화면 배경 |
| Surface | `--color-surface` | `#F5F5F5` | 카드 배경, 입력창, 빈 이미지 영역 |
| Border | `--color-border` | `#E5E5E5` | 구분선, 카드 테두리 |
| Text Primary | `--color-text-primary` | `#111111` | 제목, 상품명, 가격 |
| Text Secondary | `--color-text-secondary` | `#666666` | 브랜드명, 보조 설명 |
| Text Muted | `--color-text-muted` | `#999999` | 안내 문구, 비활성 텍스트 |
| Danger | `--color-danger` | `#DC2626` | 삭제, 오류 메시지 |
| Success | `--color-success` | `#16A34A` | 추천 사이즈, 담기 완료 |
| 무신사 배지 | `--color-mall-musinsa` | `#111111` | 배경 `#111111`, 글자 `#FFFFFF` |
| 29CM 배지 | `--color-mall-29cm` | `#375FFF` | 배경 `#EEF2FF`, 글자 `#375FFF` |

## 2. 타이포그래피 (Typography)

- **폰트:** `Noto Sans KR` (`next/font/google`, weight: 400, 500, 600, 700)

| 역할 | 크기 | 행간 | 굵기 | Tailwind 클래스 |
| :--- | :--- | :--- | :--- | :--- |
| Page Title | 20px | 28px | 700 | `text-xl font-bold` |
| Section Title | 16px | 24px | 600 | `text-base font-semibold` |
| Body | 14px | 20px | 400 | `text-sm font-normal` |
| Label / Button | 14px | 20px | 600 | `text-sm font-semibold` |
| Caption / Badge | 12px | 16px | 500 | `text-xs font-medium` |

## 3. 간격 (Spacing — 4px 배수)

| 토큰명 | 값 | Tailwind | 주요 용도 |
| :--- | :--- | :--- | :--- |
| `--space-1` | 4px | `p-1` / `gap-1` | 배지 내부, 아이콘-텍스트 간격 |
| `--space-2` | 8px | `p-2` / `gap-2` | 요소 간 기본 간격 |
| `--space-3` | 12px | `p-3` / `gap-3` | 카드 내부 패딩, 리스트 항목 간격 |
| `--space-4` | 16px | `p-4` / `gap-4` | 화면 좌우 여백, 카드 패딩 |
| `--space-6` | 24px | `p-6` / `gap-6` | 섹션 간 간격 |
| `--space-8` | 32px | `p-8` / `gap-8` | 상·하단 큰 구분 여백 |

## 4. 모서리 (Border Radius)

| 토큰명 | 값 | Tailwind | 용도 |
| :--- | :--- | :--- | :--- |
| `--radius-sm` | 4px | `rounded` | 쇼핑몰 배지, 사이즈 태그 |
| `--radius-md` | 8px | `rounded-lg` | 버튼, 입력창, 썸네일 |
| `--radius-lg` | 12px | `rounded-xl` | 상품 카드, 모달·시트 |
| `--radius-full` | 9999px | `rounded-full` | 필터 칩, 원형 아이콘 버튼 |

## 5. 화면 폭 기준 (Responsive)

- **크롬 사이드 패널:** `360px` ~ `400px` (가로 스크롤 금지, 모든 텍스트 `min-w-0` 적용)
- **모바일 시안 기준:** `390px`
- **PC 웹 컨테이너:** 최대 `1024px` (단일 페이지 폼·장바구니는 중앙 정렬)
## 디자인 출처

- UI 키트: Open Fashion - Free eCommerce UI Kit (Figma Community)
