# 입어봄 MCP 서버 (#30)

Claude 같은 AI가 내 장바구니와 옷장을 보고 코디를 만들고, 내 옷 기준으로 사이즈를 비교하게 해 주는 MCP 서버입니다.

## 도구

| 도구 | 하는 일 | 내 데이터를 바꾸나 |
|---|---|---|
| `list_cart` | 장바구니 옷의 사이즈, 가격, 실측(cm) 보기 | 아니요 |
| `list_closet` | 내 옷장 보기 (산 옷 + 직접 올린 옷) | 아니요 |
| `make_outfit` | 고른 옷을 코디로 저장하고, 코디 보드 링크와 내 마네킹에 입혀 볼 AI 피팅 링크 주기 | 코디가 하나 추가됨 |
| `compare_size` | 사이즈별로 내 옷과의 차이(cm)를 계산하고 가장 가까운 사이즈 알려 주기 | 아니요 |

`make_outfit`의 AI 피팅 링크(`try_on_url`)에는 상의·하의·아우터만 들어갑니다. 가방처럼 입힐 수 없거나 종류를 모르는 옷은 `not_in_try_on`으로 알려 줍니다. 직접 올린 옷은 링크를 열어도 바로 입혀지지 않고, 본인이 화면에서 누르고 동의해야 사진이 구글 AI로 갑니다.

`compare_size`는 등록한 기준 옷과 비교합니다. 기준 옷이 없으면 실측이 있는 옷장 옷을 골라 비교할 수 있습니다.

## 준비

1. Node.js 22.18 이상이 필요합니다.
2. `web/.env.local`에 `NEXT_PUBLIC_SUPABASE_URL`과 `NEXT_PUBLIC_SUPABASE_ANON_KEY`를 넣습니다. 서버 전용 키(`SUPABASE_SERVICE_ROLE_KEY`)는 이 서버에서 쓰지 않습니다.
   - 내 컴퓨터에서 켠 사이트를 쓰면 `IBEOBOM_SITE_URL=http://localhost:3000`도 넣습니다. 없으면 코디 링크가 배포한 사이트로 열려서, 내 DB에 저장한 옷이 보이지 않습니다.
3. 설치하고 로그인합니다.

```bash
cd mcp-server
npm ci
npm run login
```

`npm run login`이 보여 주는 주소를 브라우저에서 열고, 입어봄에서 옷을 담은 것과 같은 Google 계정으로 로그인합니다. 로그인 주소로 3000번 포트를 쓰기 때문에, 웹사이트 개발 서버가 켜져 있으면 잠깐 끄고 실행합니다.

## Claude에 연결하기

아래 `/절대/경로`는 저장소를 받은 위치로 바꿉니다.

Claude Code:

```bash
claude mcp add ibeobom -- node --no-warnings /절대/경로/ibeobom/mcp-server/src/index.ts
```

Claude 데스크톱 앱: 설정 → 개발자 → 구성 편집에서 아래 내용을 넣고 앱을 다시 시작합니다. `node`를 못 찾으면 `which node`로 나온 전체 경로를 씁니다.

```json
{
  "mcpServers": {
    "ibeobom": {
      "command": "node",
      "args": ["--no-warnings", "/절대/경로/ibeobom/mcp-server/src/index.ts"]
    }
  }
}
```

이렇게 말해 보세요.

- "내 장바구니랑 옷장 보고 출근룩 하나 만들어서 저장해 줘"
- "장바구니에 있는 니트, 내 기준 옷이랑 비교하면 어떤 사이즈가 맞아?"

## 안전하게 만든 점

- 공개 키와 본인 로그인만 씁니다. 그래서 DB 규칙(RLS)에 따라 본인 데이터만 읽고 쓸 수 있습니다.
- 코디를 저장할 때 내 장바구니나 옷장에 없는 옷이 섞여 있으면 저장하지 않습니다.
- 사이즈 차이와 추천은 AI가 아니라 코드가 계산합니다. 웹사이트의 사이즈 비교와 같은 함수를 씁니다.
- 이 서버는 AI 피팅을 직접 부르지 않고 링크만 줍니다. 로그인한 본인이 열어야 입혀집니다.
- 옷을 지우거나 결제하는 도구는 없습니다.
- 로그인 정보는 `~/.ibeobom/session.json`에 본인만 읽을 수 있게 저장됩니다. 로그아웃하려면 이 파일을 지우면 됩니다.

## 테스트

```bash
npm test
npm run typecheck
```
