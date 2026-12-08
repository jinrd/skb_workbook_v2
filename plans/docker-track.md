# Docker 학습 트랙

목표: 운영 PC에서 쓰는 Docker 명령, `Dockerfile`, compose 파일을 줄마다 설명할 수 있을 만큼 이해한 뒤에 씁니다. 2026-11-29에 정했습니다.

## 원칙
1. 아래층부터 쌓습니다: `docker run` → compose → `Dockerfile` → 운영 구성.
2. 줄마다 "이 줄을 지우면 어떻게 되나?"에 답할 수 있어야 씁니다.
3. 일부러 망가뜨려 보고 에러를 직접 봅니다.
4. 운영 PC 전에 내 PC에서 운영과 같은 구성으로 리허설합니다(백업, 복원, 업데이트, 롤백).

## 단계
| 단계 | 언제 | 배우는 것 | 파일 | 상태 |
|---|---|---|---|---|
| D1 | 스키마 세션 전 | 이미지·컨테이너, `docker run`, `-p`, `-e`, `-v`, `ps`, `logs`, `exec`, `stop`, `rm` | 손으로 Postgres 띄우기 | 완료(2026-11-29, 세션 03) |
| D2 | 스키마 세션 전 | compose: `services`, `ports`, `volumes`, `healthcheck`, 초기화 SQL | `docker-compose.dev.yml` 다시 타이핑 | 완료(2026-11-29, 세션 04) |
| D3 | 기능 몇 개 이후 | `Dockerfile`: 레이어·캐시, 멀티 스테이지, `.dockerignore`, non-root | `Dockerfile` 다시 타이핑 | |
| D4 | 배포 전 | 운영 compose: 앱+DB+Dozzle, 네트워크, `restart`, 로그 `max-size`, NAS 바인드, 비밀값 | `docker-compose.prod.yml` 작성 | |
| D5 | 배포 전 | 백업·복원, 업데이트, 롤백, 디스크 정리, 장애 시 로그 보기 | 내 PC 리허설, 절차 문서 | |
| D6 | 배포 | 운영 PC 첫 배포 | 리허설 절차 그대로 | |

## 확인 질문 (D2를 마치면 답할 수 있어야 함)
- `ports: "127.0.0.1:5442:5432"`의 세 부분은 각각 무엇이고, `127.0.0.1`을 빼면 무엇이 위험한가?
- `docker compose down`과 `down -v`의 차이는? 운영에서 `-v`를 치면?
- 컨테이너를 지웠다 다시 만들어도 DB 데이터가 남는 이유는?
- `init-local.sql`은 왜 처음 한 번만 실행되나?

각 단계의 세션 기록은 `YYYY-MM-DD-NN-docker-dN-....md`로 남깁니다.
