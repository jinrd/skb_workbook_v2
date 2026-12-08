# 2026-12-08 세션 11: 출석 1년 보관 정리

## 목표
출석(입퇴실) 기록을 1년 보관하는 규칙(2026-11-29 결정, data-safety.md)을 구현합니다.

## 구현한 것
- 매월 1일 0시(KST) pg-boss 예약 작업이 "1년 지난 달"(현재 달 − 13개월)의 출석을 정리합니다. 예) 2027-02-01에 2026-01. 달은 수업 시작 시각의 KST 달(출석 Excel과 같음)이라 최소 1년, 최대 1년 1개월 남습니다(사용자 결정).
- 지우기 전에 그 달 전체 반 출석을 Excel(`출석기록_백업_YYYY-MM.xlsx`, 기존 출석 Excel 빌더 재사용)로 `BACKUP_DIR`에 만들고, 다시 열어 행 수가 DB 건수와 같을 때만 한 트랜잭션으로 건수를 재확인·삭제·감사 로그(`attendance.cleanup`)를 씁니다. 실패하면 아무것도 지우지 않고 오류(pg-boss가 1시간 간격 3번 재시도). 사용자 결정은 "백업 후 삭제".
- 서버가 꺼져 있어 놓친 달은 한 번에 오래된 순으로 따라잡고, 이미 정리한 달은 건너뜁니다. 1년이 안 지난 달은 거부합니다. 출석이 없는 달은 백업·감사 로그를 만들지 않습니다.
- 수동 실행: `pnpm cleanup:attendance <YYYY-MM> [--dry-run]`.
- 변경 기록 화면에 문구("○년 ○월 출석 기록을 정리했습니다", "반" 열은 "전체 반").
- `attendances`를 참조하는 외래 키가 없어 마이그레이션이 필요 없었습니다. 사진 같은 파일도 없습니다.

## 만들거나 고친 파일
| 파일 | 작성 | 내용 |
|---|---|---|
| src/lib/attendance-cleanup-rules.ts, .test.ts | Claude | 대상 달 계산, cron, 백업 이름, 테스트(KST 경계, 해·달 넘어감) |
| src/lib/attendance-cleanup.ts | Claude | 백업 → 확인 → 트랜잭션 삭제, 놓친 달 목록 |
| src/lib/attendance.ts, excel/attendance-workbook.ts(.test.ts) | Claude | 전체 반 조회, 백업 행 수 확인 함수 |
| src/lib/jobs.ts | Claude | 월간 큐 추가 |
| scripts/cleanup-attendance.ts, package.json | Claude | 수동 실행 |
| src/lib/audit-log.ts, audit-log-text.ts(.test.ts) | Claude | 감사 로그 종류와 문구 |
| .claude/rules/data-safety.md | Claude | 구현 내용 반영 |

## 확인
- `pnpm lint`, `pnpm typecheck`, `pnpm test`: 통과(27개 파일, 170개 테스트), `pnpm build` 통과
- 개발 DB 임시 스크립트(지움): 2025-06 출석 2건(KST 6/1 00:30 포함)·2025-07 1건(KST 7/1 00:30)을 넣고 dry-run → 1년 안 달 거부 → 실제 정리 → 다시 실행 시 건너뜀 → 놓친 달 목록 갱신 → 감사 로그 2줄, 백업 파일 2개. 최근 출석은 그대로.
- 개발 DB 감사 로그 2줄과 `.data/backups`의 백업 파일 2개가 남았습니다(개발용).
- 확인 안 함: 예약 작업이 실제로 매월 1일에 도는지(pg-boss 스케줄 등록만 확인), 운영 BACKUP_DIR, 출석이 많은 달의 소요 시간.

## 남은 일 / 다음 세션에서 할 일
- [ ] 화면 확인(세션 08~10 화면 포함)
- [ ] `design-guide.md` 5장 메뉴 기록 정정
- [ ] 관리자 "전체 반" Excel, 월간 PDF에 추이
- [ ] 운영 배포 전: BACKUP_DIR 지정과 백업 폴더 보존(docker-track.md 확인)

## UI 개선 후보
- 없음(화면 없는 세션)
