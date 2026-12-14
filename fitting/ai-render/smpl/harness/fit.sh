#!/bin/sh
# 4단계: 합격한 렌더를 사이즈마다 맞춰 합성. 쓰기: sh fit.sh <run-id> <garment-id>
cd "$(dirname "$0")"
PY=${HARNESS_PY:-python3}
RAW=$(cat "runs/$1/best-$2.txt") && "$PY" post.py fit "$1" "$RAW"
