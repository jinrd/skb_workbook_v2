# 2026-11-29 세션 01: 프로젝트 초기 세팅

## 목표
v2 기술 스택을 정하고, 기능 개발을 시작할 수 있는 뼈대와 작업 규칙을 만듭니다.

## 구현한 것
- 기술 스택 결정(TypeScript, Next.js 16.4, PostgreSQL, Kysely, Better Auth, NAS 첨부, pino + Dozzle)
- Next.js 프로젝트 뼈대, 로컬 개발·테스트 Postgres(docker compose), Kysely 설정
- 로그와 에러 수집: pino 로거, `instrumentation.ts`, `error.tsx`/`global-error.tsx`, 오류 수집 API, 서버 소스맵 복사
- KST 시간 유틸과 테스트
- 작업 규칙: `.claude/rules/`, `v1-reference` 에이전트, Typing Practice 출력 스타일, 세션 기록(`plans/`)

## 만들거나 고친 파일
| 파일 | 작성 | 내용 |
|---|---|---|
| CLAUDE.md, .claude/rules/*.md | Claude | 프로젝트 안내와 규칙 |
| .claude/agents/v1-reference.md | Claude | v1 동작 확인용 에이전트 |
| .claude/output-styles/typing-practice.md | Claude | 따라 적기 학습 모드 |
| .claude/rules/session-log.md, plans/README.md | Claude | 세션 기록 규칙과 양식 |
| package.json, next.config.ts, kysely.config.ts, vitest.config.mts | Claude | 프로젝트 설정 |
| Dockerfile, docker-compose.dev.yml, env.example | Claude | 컨테이너와 로컬 DB |
| src/lib/(logger, env, db, db-types, time, report-client-error).ts | Claude | 공통 라이브러리 |
| src/instrumentation*.ts, src/app/(error, global-error, layout, page).tsx | Claude | 에러 수집과 기본 화면 |
| src/app/api/client-errors/route.ts | Claude | 브라우저 오류 수집 API |
| scripts/(build, db, test)/* | Claude | 소스맵 복사, 로컬 DB 초기화, 테스트 보조 |

이 세션의 코드는 학습 모드를 켜기 전에 Claude가 썼습니다. 공부할 때는 Typing Practice 규칙대로 한 파일씩 설명을 듣고 다시 타이핑합니다.

## 새로 배운 개념
- (이 세션은 세팅 위주라 따로 적지 않음)

## 확인
- standalone 실행과 Docker 이미지에서 원본 파일:줄 스택 출력: 확인함(tech-stack.md 기록 기준)
- `pnpm typecheck`, `pnpm test`, `pnpm lint`: 이 기록을 쓰면서 다시 실행하지 않음

## 결정한 것
- 기술 스택 전체: `.claude/rules/tech-stack.md`에 반영
- 세션마다 기능 하나, 기록은 `plans/`에 남김

## 남은 일 / 다음 세션에서 할 일
- [ ] 아직 정하지 않은 것 결정: 수업 자동 열기·닫기 방식, PDF·Excel·차트 라이브러리, v1 첨부 이전 방법
- [ ] 첫 기능 정하기(예: DB 스키마 초안과 첫 마이그레이션, 또는 강사·관리자 로그인)
