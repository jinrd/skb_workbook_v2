# 운영 이미지 (Next.js standalone)
FROM node:24-alpine AS base
RUN corepack enable
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# 빌드(정적 페이지 수집) 중에도 env()가 호출되어 필수 환경 변수가 없으면 실패합니다(.dockerignore가 .env*를 뺌).
# 빌드 때만 쓰는 가짜 값입니다. ENV가 아니라 이 RUN에서만 쓰므로 실행 이미지에 들어가지 않고, 진짜 값은 compose가 실행 때 넣습니다.
RUN DATABASE_URL=postgres://build:build@127.0.0.1:1/build \
    BETTER_AUTH_SECRET=build-only-placeholder-secret-0123456789abcdef \
    BETTER_AUTH_URL=http://localhost:3000 \
    pnpm build

FROM node:24-alpine AS runner
WORKDIR /app
# --enable-source-maps: 에러 스택을 원본 파일:줄로 보여 줍니다(next.config.ts의 serverSourceMaps와 함께).
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    NODE_OPTIONS=--enable-source-maps
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
USER app
EXPOSE 3000
CMD ["node", "server.js"]

# 관리 명령용 이미지(마이그레이션, 계정 만들기, 정리 작업). 앱 이미지(runner)에는 들어가지 않습니다.
# 전체 node_modules(tsx, kysely-ctl 포함)와 소스가 필요해서 deps에서 가져옵니다. 운영자가 백업한 뒤 손으로 실행합니다.
# 예) docker compose run --rm tools pnpm exec kysely migrate:latest
FROM base AS tools
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NODE_ENV=production
