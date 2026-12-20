#!/usr/bin/env bash
# 배포된 사이트를 읽기만 해서 확인한다. 하나라도 실패하면 1로 끝난다.
set -u
SITE="${SITE:-https://ibeobom.vercel.app}"
REPO="${REPO:-jeong93920/ibeobom}"
bad=0
say() { if [ "$1" = ok ]; then echo "  통과  $2"; else echo "  실패  $2"; bad=1; fi; }
code() { curl -s -o /dev/null -m 20 -w '%{http_code}' "$1"; }

echo "배포"
sha=$(gh api "repos/$REPO/commits/main" --jq .sha) || exit 1
state=$(gh api "repos/$REPO/commits/$sha/status" --jq .state)
case "$state" in
  success) say ok "main ${sha:0:7} 배포됨" ;;
  pending) echo "  main ${sha:0:7} 배포 중. 1분 뒤에 다시 실행해 주세요."; exit 2 ;;
  *) say no "main ${sha:0:7} 배포 상태: $state" ;;
esac

echo "화면 (200이어야 함)"
for path in / /cart /add /ai-fitting /fitting-room /closet /body-profile /mannequin/index.html; do
  c=$(code "$SITE$path"); [ "$c" = 200 ] && say ok "$path" || say no "$path → $c"
done

echo "로그인하지 않으면 막는 API (401이어야 함)"
for path in /api/cart /api/closet /api/looks /api/body-profile /api/reference-garments /api/fitting; do
  c=$(code "$SITE$path"); [ "$c" = 401 ] && say ok "$path" || say no "$path → $c"
done

[ "$bad" = 0 ] && echo "모두 통과" || echo "실패한 것이 있어요"
exit "$bad"
