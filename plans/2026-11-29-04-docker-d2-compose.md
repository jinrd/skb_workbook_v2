# 2026-11-29 세션 04: Docker D2, `docker-compose.dev.yml` 다시 쓰기

## 목표
D1의 `docker run` 옵션을 compose 키와 맞춰 보면서, 개발 DB용 `docker-compose.dev.yml`을 지우고 직접 다시 타이핑합니다(`plans/docker-track.md`의 D2).

## 구현한 것
- `docker-compose.dev.yml`을 사용자가 다시 작성했습니다. 기존 파일과 내용이 같고, 차이는 맨 아래 `volumes:` 앞의 빈 줄 하나뿐입니다.
- 기존 개발 DB 볼륨이 그대로 붙어서 `skb_v2_dev`, `skb_v2_test`가 남아 있음을 확인했습니다.
- VS Code 터미널을 bash에서 zsh로 바꿨습니다(pnpm 실행 문제 해결).

## 만들거나 고친 파일
| 파일 | 작성 | 내용 |
|---|---|---|
| docker-compose.dev.yml | 사용자 | 로컬 개발·테스트 Postgres |
| docker-compose.dev.yml.bak | 사용자 | 비교용 백업. 확인한 뒤 삭제 |

## 실행한 명령 (사용자가 직접)
| 명령 | 확인한 것 |
|---|---|
| `pnpm db:down` | 컨테이너·네트워크는 지워지고 볼륨은 남음 |
| `docker compose -f docker-compose.dev.yml config` | 해석 결과 확인(`host_ip`, `published`, `target`, 자동 생성되는 `default` 네트워크) |
| `diff ... .bak ...` | 백업과 비교 |
| `pnpm db:up` | `Healthy`까지 기다린 뒤 끝남(`--wait`) |
| `docker exec ... psql -c '\l'` | 기존 DB 두 개가 남아 있음 |

## 만난 에러
- `service "postgres" refers to undefined volume scripts/db/init-local.sql`: 바인드 마운트 앞의 `./`가 빠져서, compose가 그 값을 볼륨 이름으로 읽었습니다. `./`를 붙여 해결했습니다.
- VS Code bash에서 `pnpm` 실행 시 `env: node: No such file or directory`: pnpm 스크립트 첫 줄이 `#!/usr/bin/env node`인데, keg-only인 `node@24` 경로가 `~/.zshrc`에만 있고 `~/.bash_profile`에는 없었습니다. VS Code 기본 터미널을 zsh로 바꿔 해결했습니다.

## 새로 배운 개념
- compose는 `docker run` 옵션을 파일로 적어 둔 것입니다: `image`, `container_name`(`--name`), `environment`(`-e`), `ports`(`-p`), `volumes`(`-v`), `up -d`(`-d`).
- 프로젝트 이름(`name:`)이 볼륨·네트워크 이름 앞에 붙습니다(`skb-workbook-v2-local_skb_v2_local_pg`). 이름을 바꾸면 새 빈 볼륨이 생깁니다.
- compose는 프로젝트마다 `default` 네트워크를 만들고, 같은 네트워크의 컨테이너는 서비스 이름으로 서로 접속합니다(D4에서 앱이 `postgres:5432`로 접속).
- YAML: 스페이스로만 들여쓰기, `-`는 목록 항목, 포트는 따옴표로 감쌈.
- 서비스 안 `volumes:`는 "무엇을 연결할지", 맨 아래 `volumes:`는 "이름 붙은 볼륨 선언". 바인드 마운트는 선언하지 않습니다. 왼쪽이 `./`, `/`, `~`로 시작하면 바인드 마운트, 아니면 볼륨 이름입니다.
- `:ro`: 컨테이너가 연결된 파일을 고칠 수 없게 합니다.
- `healthcheck`: "켜짐"과 "준비됨"은 다릅니다. `pg_isready`가 종료 코드 0이면 healthy. `up --wait`는 healthy까지 기다립니다.
- postgres 이미지는 시작할 때 데이터 폴더가 비어 있는지만 봅니다. 비어 있을 때만 `POSTGRES_*`를 적용하고 `/docker-entrypoint-initdb.d/`를 실행합니다. 실행 기록을 따로 남기지 않습니다.
- compose에서 `POSTGRES_PASSWORD`를 바꾸고 `down`/`up`해도 DB 비밀번호는 바뀌지 않습니다. healthcheck, 로그, 컨테이너 안 접속(`trust`)은 모두 정상으로 보이고 앱만 `password authentication failed`가 납니다. 바꾸려면 `ALTER USER`, 앱 환경 변수, compose 값을 함께 맞춥니다.
- `127.0.0.1`을 빼면 접근이 막히는 것이 아니라 `0.0.0.0`(모든 네트워크)으로 열립니다.

## 확인 질문 결과
| # | 질문 | 결과 |
|---|---|---|
| 1 | 포트 세 부분과 `127.0.0.1`의 의미 | 처음 답이 반대였음(빼면 "막힌다" → 실제로는 "모두에게 열린다"). 보충함 |
| 2 | `down`과 `down -v` | 정답 |
| 3 | 컨테이너를 지워도 데이터가 남는 이유 | 정답 |
| 4 | `init-local.sql`이 한 번만 실행되는 이유 | 거의 정답("실행 기록"이 아니라 "데이터 폴더가 비었는지"로 판단) |
| 5 | `./`가 없을 때의 에러 | 정답 |
| 6 | compose 비밀번호 변경의 효과 | 다시 설명함. 이해함 |

## 확인
- `pnpm db:up` 후 `Up (healthy)`, DB 목록 정상
- 백업 파일 삭제 확인
- D1에서 남은 익명 볼륨 `4da2b3...` 삭제 확인
- `pnpm typecheck`, `pnpm test`, `pnpm lint`: 코드 변경이 없어 실행하지 않음

## 남은 일 / 다음 세션에서 할 일
- [ ] DB 스키마 초안과 첫 마이그레이션(v1 Prisma 모델 18개를 v2 테이블과 대응, 강사 로그인에 필요한 테이블부터)
- [ ] Docker D3(`Dockerfile`)는 기능이 몇 개 생긴 뒤
