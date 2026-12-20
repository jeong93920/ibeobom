# web

입어봄 웹사이트입니다. Next.js(App Router), React, TypeScript, Tailwind CSS로 만들었습니다.

실행하려면 Supabase와 환경 변수가 필요합니다. 순서는 [저장소 README의 실행 방법](../README.md#실행-방법)을, 배포는 [배포하기](../docs/deploy.md)를 봅니다.

| 폴더 | 내용 |
|---|---|
| `src/app/` | 화면과 API (`src/app/api/`) |
| `src/components/` | 여러 화면에서 같이 쓰는 조각 |
| `src/lib/` | 로그인, 피팅룸 계산, AI 피팅(`fitting-render/`) |
| `public/mannequin/` | 마네킹을 그리고 AI가 그린 옷을 오려 내는 화면 |
| `schema.sql` | 새 DB를 만들 때 한 번 실행하는 표와 접근 규칙 |
| `migrations/` | 예전에 만든 DB를 고칠 때 쓰는 SQL |

테스트와 검사는 저장소 맨 위 폴더에서 돌립니다.

```bash
npm run test:web
npm run lint --workspace web
npm run build --workspace web
```
