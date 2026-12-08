# 2026-12-08 세션 01: 퇴실과 자동 퇴실, 반 출석 탭

## 목표
학생이 직접 퇴실하고, 퇴실하지 않은 학생은 수업 끝에 자동 퇴실되게 합니다. 강사·관리자는 반 안의 출석 탭에서 입퇴실을 봅니다. 이것으로 출석 Excel의 "퇴실 방식"을 채울 수 있습니다.

## 구현한 것
- 학생 화면: "이 기기에서 나가기"를 **[퇴실하기]**로 바꿨습니다. 누르면 퇴실 시각(manual)을 남기고, 그 학생의 이 수업 세션을 모든 기기에서 끝낸 뒤 "퇴실했습니다" 안내(`/student?exited=1`)를 보여 줍니다.
- 다시 입장: 같은 수업 시간 안에 반 QR로 다시 들어오면 퇴실 기록을 지우고 다시 수업 중으로 둡니다. 입실 시각은 처음 값을 그대로 둡니다.
- 자동 퇴실: 퇴실 시각은 그 수업의 **제출 마감**(수업 끝 + 제출 유예, v1과 같음)입니다.
  - DB에는 pg-boss 예약 작업이 **매일 밤 10시(KST)**에 적습니다. 서버가 꺼져 있어 놓친 실행은 켜질 때 한 번 돕니다.
  - 밤 10시를 넘겨 끝나는 수업은 다음 날 처리됩니다. 그래도 퇴실 시각은 그 수업의 마감으로 적힙니다.
  - 작업이 돌기 전에도 화면은 마감이 지난 행을 자동 퇴실로 계산해 보여 줍니다(`effectiveExit`).
- 반 안에 **출석 탭**을 만들었습니다(`/teacher/dashboard/classes/[id]/attendance`).
  - 권한: 관리자와 그 반 담당 강사(`requireClassAccess`). 보관된 반도 볼 수 있습니다.
  - 기간 고르기는 기록 탭과 같습니다(KST 날짜, 최대 31일). 수업별로 묶어 학생, 입실, 퇴실, 퇴실 방식(직접 / 수업 끝 자동 / 수업 중), 머문 시간을 보여 줍니다. PC는 표, 모바일은 카드입니다.
  - 반에서 뺀 학생의 출석도 "(반에서 뺌)" 표시와 함께 보입니다.
- 기록 탭의 기간 고르기를 공통 컴포넌트 `RangePicker`로 옮겼습니다. 모양은 바꾸지 않았습니다.

## 만들거나 고친 파일
| 파일 | 작성 | 내용 |
|---|---|---|
| package.json, pnpm-lock.yaml | Claude | pg-boss 12.41.0. `db:codegen`이 `pgboss.*` 테이블을 빼도록 함 |
| migrations/1796689638534_attendance-closes-at.ts | Claude | `attendances.closesAt`(입장할 때의 제출 마감). 기존 행은 수업 끝 + 반 유예로 채움. 퇴실 시각·방식이 함께 있거나 함께 없게 하는 CHECK, 미퇴실 부분 인덱스 |
| src/lib/db-types.ts | Claude | 다시 생성 |
| src/lib/attendance-rules.ts, .test.ts | Claude | 화면용 퇴실 계산, 머문 시간, 작업 시각(순수 함수) |
| src/lib/attendance.ts | Claude | `exitClass`(트랜잭션), `closeEndedAttendances`, `listClassAttendance` |
| src/lib/jobs.ts | Claude | pg-boss 시작, 자동 퇴실 큐·작업자·예약 |
| src/instrumentation.ts | Claude | `register`에서 예약 작업 시작. 빌드 중에는 안 돌고, 실패해도 서버 시작은 막지 않음 |
| src/lib/student-entry.ts | Claude | 입실에 closesAt 저장, 다시 입장하면 퇴실 지움 |
| src/app/student/actions.ts, page.tsx | Claude | `exitAction`, [퇴실하기], 퇴실 안내 |
| src/app/teacher/dashboard/classes/[classId]/attendance/page.tsx | Claude | 출석 탭 |
| src/app/teacher/dashboard/classes/[classId]/range-picker.tsx | Claude | 기간 고르기 공통 컴포넌트(기록 탭에서 옮김) |
| src/app/teacher/dashboard/classes/[classId]/records/page.tsx | Claude | `RangePicker` 사용 |
| src/app/teacher/dashboard/classes/[classId]/class-tabs.tsx | Claude | 출석 탭 추가(기록·출석·학생·과제·설정) |
| .claude/rules/tech-stack.md, permissions.md | Claude | 예약 작업 = pg-boss, 퇴실 규칙 |

## 새로 배운 개념
- pg-boss `schedule(name, cron, data, { tz, missed })`: 예약은 DB(`pgboss.schedule`)에 한 번 저장되어 서버가 여러 개여도 한 번만 돕니다. `missed: "once"`이면 꺼져 있던 동안 놓친 실행을 한 번 보냅니다. `start()`가 처음에 `pgboss` schema를 만듭니다(Context7 pg-boss 문서).
- Next.js `instrumentation.ts`의 `register`는 서버 인스턴스가 시작될 때 한 번 불립니다. Node 전용 코드는 `NEXT_RUNTIME === "nodejs"`에서 동적 import합니다(`node_modules/next/dist/docs/01-app/02-guides/instrumentation.md`).

## 확인
- `pnpm lint`: 통과
- `pnpm typecheck`: 통과
- `pnpm test`: 통과(17개 파일, 105개 테스트. 새로 attendance-rules 7개: 마감 1초 전은 수업 중, 마감 시각은 자동 퇴실, 다음 날 새벽에 봐도 퇴실 시각은 마감, 자정을 넘는 머문 시간)
- `pnpm build`: 통과. standalone 서버(`node .next/standalone/server.js`)를 잠깐 띄워 "예약 작업을 시작했습니다" 로그 확인
- 개발 DB: `pnpm db:migrate`(새 마이그레이션 반영), `pgboss.schedule`에 `0 22 * * *` / `Asia/Seoul` / `missed: once` 저장 확인
- 개발 DB에서 실제 함수 확인(스크립트, scratchpad):
  - 입장하면 closesAt이 22:10 KST
  - 두 기기로 입장한 뒤 퇴실하면 manual이 남고 살아 있는 세션 0개
  - 다시 입장하면 퇴실이 지워지고 입실 시각은 처음 값
  - 마감 1초 전 작업은 건드리지 않고, 마감 시각 작업은 퇴실 = 마감 시각(auto). 다시 돌리면 0건
  - 출석 목록에 포함
- 개발 서버에 작업 하나를 바로 넣어 작업자가 실행하는 것을 확인함(로그 `count: 0`)
- 브라우저(390px, 학생): 반 QR 주소 → 이름·PIN 입장 → [퇴실하기] → "퇴실했습니다" 화면. DB에 manual 퇴실, 세션 0개
- 강사 출석 탭 화면: 로그인 안 하면 로그인으로 보내는 것을 확인했습니다. 원장 계정으로 zz시험반 출석 탭에서 zz최퇴실의 입실·퇴실 기록이 보이는 것은 사용자가 확인했습니다. 담당 강사는 출석이 보이고, 담당하지 않은 강사는 주소로 들어가도 "찾을 수 없음"이 나오는 것도 사용자가 확인했습니다
- 휴대폰 실기기: 확인 안 함(배포 뒤에 모아서)

## 개발용 시험 데이터
- zz시험반에 학생 `zz최퇴실`을 더했습니다(이번 확인용, 지우지 않음. PIN은 기록하지 않음). 오늘(12-08) 출석 1줄(직접 퇴실)이 있습니다.

## 결정한 것
- 예약 작업은 pg-boss로 합니다(사용자 결정, tech-stack.md 반영). 연간 정리 배치도 같은 방식으로 합니다.
- 자동 퇴실은 매일 밤 10시(학원 문 닫는 시간)에 한 번 돌립니다(사용자 제안).
- 자동 퇴실 시각은 제출 마감(사용자 결정, v1과 같음). 입장할 때의 마감을 `closesAt`에 남겨, 반 설정을 바꿔도 지난 수업의 값은 그대로입니다.
- 퇴실하면 그 수업의 모든 기기 세션을 끝냅니다(사용자 결정). 다시 입장하면 퇴실을 지웁니다(사용자 결정). permissions.md 반영.
- 학생 화면의 "이 기기에서 나가기"는 없애고 [퇴실하기]만 둡니다(v1과 같음).
- 자동 퇴실은 날마다 도는 일상 작업이라 감사 로그에는 남기지 않고 앱 로그(건수)만 남깁니다.

## 운영 반영 때 할 일
- 운영 DB를 백업한 뒤 새 마이그레이션을 반영합니다.
- pg-boss가 처음 시작할 때 `pgboss` schema를 만듭니다. 운영 DB 사용자에게 schema 생성 권한이 있는지 확인합니다.

## 남은 일 / 다음 세션에서 할 일
- [ ] 출석 Excel(export-spec 2장): 이제 퇴실 방식이 채워짐. `listClassAttendance` + `effectiveExit`를 쓰고 출석 탭에 월 고르기를 붙임
- [ ] 연간 정리 배치(1월 1일, 2년 전 한 해): `jobs.ts`에 큐를 더함(`0 0 1 1 *`, KST, missed once). 백업 → 다시 읽어 행 수 확인 → 메모·사진 삭제
- [ ] 출석 1년 보관 정리(data-safety.md)도 같은 배치에서 할지 정하기
- [ ] 출석 탭에 "입실 안 한 등록 학생" 보여 주기(검토)
- [ ] 관리자 "전체 반" Excel, 학생 상세와 월간 PDF, 분석 화면
- [ ] 세션 08에서 넘어온 나머지(저장소 연결 확인, 기록 필터, 사진 zip, PIN 잠금 표시, 한국어 404, 학생 세션 정리, 비밀번호 변경, 테스트 DB 기반, v1 이전 계획)

## UI 개선 후보
- 반 안의 탭이 다섯 개가 되었습니다. 390px에서 한 줄에 들어가는지 확인이 필요합니다(로그인 화면 확인 못 함).
- 출석 탭에서 수업 제목("12월 8일 (화) 09:00–22:00 수업")과 입실 수가 같은 줄에 있어 모바일에서 두 줄로 나뉠 수 있습니다.
- 출석 탭의 "수업 중" 상태에 별도 표시(배지 등)가 없습니다. 글자만 씁니다.
- 학생 [퇴실하기]는 확인 없이 바로 실행됩니다(다시 입장으로 되돌릴 수 있어서). 잘못 누름이 잦으면 펼침 확인을 검토합니다.
- 기록 탭과 같은 기간 고르기가 출석 탭에서도 목록을 아래로 밀어냅니다(세션 08 후보와 같은 문제).
- 앞 세션의 후보도 남아 있습니다(세션 07·08 목록).
