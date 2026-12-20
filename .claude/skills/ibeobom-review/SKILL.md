---
name: ibeobom-review
description: 입어봄 저장소의 PR을 올리기 전 점검하거나, 팀원 PR을 리뷰하고 머지한다. "PR 올려 줘", "리뷰해 줘", "머지해 줘", "올리기 전에 확인해 줘"처럼 이 저장소의 PR을 다룰 때 쓴다. 코디를 추천하는 일에는 쓰지 않는다(ibeobom-stylist).
---

# 입어봄 PR 점검과 리뷰

규칙은 [CONTRIBUTING.md](../../../CONTRIBUTING.md)에 있다. 여기에는 우리가 실제로 놓쳤던 것을 막는 순서를 적는다. 무슨 일이 있었는지는 [challenges.md](../../../docs/challenges.md)에 있다.

## 올리기 전

1. 바뀐 폴더의 검사를 모두 돌린다.

   | 바뀐 곳 | 명령 |
   |---|---|
   | `web/` | `npm run lint --workspace web`, `npm run test:web`, `npm run build --workspace web` |
   | `fitting/` | `cd fitting && npm test` |
   | `extension/` | `cd extension && npm test && npm run typecheck && npm run build` |
   | `server/`, `shared/` | `npm run test:parser`, `test:size`, `test:cart`, `test:shared` |
   | `mcp-server/` | `cd mcp-server && npm test && npm run typecheck` |

2. 테스트가 통과해도 **실제로 쓰는 상황**에서 한 번 해 본다. 상의만, 깨끗한 사진만, 빠른 컴퓨터에서만 시험하지 않는다.
3. 그림을 바꿨으면 고친 곳만 보지 말고 그림 전체를 본다.
4. 키, 팀원의 사진과 몸 치수, `.env` 파일이 들어가지 않았는지 `git diff`로 본다.
5. PR에는 무엇을 왜 바꿨는지, 확인한 것, **확인하지 못한 것**을 나눠 적는다. 안 해 본 것을 했다고 적지 않는다.

## 리뷰할 때

1. PR의 마지막 커밋을 받아서 검사를 직접 돌린다. main이나 다른 브랜치를 시험하고 있지 않은지 커밋 번호로 확인한다.
2. 같은 기능에 닿는 **모든 길**을 찾는다. 사진 전송이나 삭제처럼 되돌릴 수 없는 일은 버튼마다, 주소로 바로 들어온 경우, API를 직접 부른 경우까지 본다.
3. 고쳐야 할 것은 다시 해 볼 수 있게 적는다: 무엇을 하면 무엇이 나오는지, 원인, 가장 간단한 고치는 방법.
4. 잘 되는 것도 무엇을 확인했는지 적는다.

## 머지할 때

1. 승인 표시만 보지 말고 **리뷰 글을 끝까지 읽는다.** 승인하면서 "이것만 고치고 머지해 달라"고 적는 경우가 있다.
2. 읽는 것과 머지하는 것을 한 명령으로 묶지 않는다.
3. 보호 규칙을 건너뛰지 않는다. 승인이 없으면 부탁하고 기다린다.
4. 배포되면 바뀐 화면을 열어 확인한다.
