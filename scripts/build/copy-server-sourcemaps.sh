#!/bin/sh
# Next.js standalone 출력에는 서버 소스맵(.map)이 복사되지 않습니다.
# 운영 에러 스택을 원본 파일:줄로 보려면 빌드 뒤 이 스크립트로 복사합니다.
set -eu
cd "$(dirname "$0")/../.."
[ -d .next/standalone/.next ] || { echo "standalone 출력이 없습니다. 먼저 pnpm build를 실행하세요." >&2; exit 1; }
count=$(cd .next && find server -name '*.map' | wc -l | tr -d ' ')
(cd .next && find server -name '*.map' | tar -cf - -T -) | (cd .next/standalone/.next && tar -xf -)
echo "서버 소스맵 ${count}개를 standalone 출력에 복사했습니다."
