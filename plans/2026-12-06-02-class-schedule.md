# 2026-12-06 세션 02: 반 시간표

## 목표
반마다 정규 시간표(요일 + 시작·종료 시각)를 둡니다. 관리자가 반 상세에서 추가·삭제하고, 반 목록에서 요약을 봅니다. 학생 제출 가능 시간 계산(KST)은 순수 함수와 경계 테스트까지 만듭니다.

## 범위에서 뺀 것
- 휴강·보강 예외: 만들지 않습니다(사용자 결정). 이 서비스는 수업이 아니라 수업에서 한 실기를 기록하기 때문입니다. CLAUDE.md "반 관리"에 반영했습니다. 기능 목록(`2026-11-29-02`)의 C2와 세션 순서 "06 시간표·휴강·보강"은 이 결정으로 시간표만 남습니다(지난 기록이라 그 파일은 고치지 않음)
- 수업 자동 열기·닫기, 실제 제출 거부: 학생 기능 때 `findSubmitWindow`를 씁니다

## v1과 다른 점 (v1-reference 확인)
- v1 `class_schedules`: `dayOfWeek`(0=일) + `startTime`·`endTime` "HH:mm" 문자열 + 행마다 preEntry·grace(항상 10이 들어가 반 설정이 사실상 무시됨). v2는 분 단위 정수, 입장 허용·제출 유예는 반 설정 하나만 씁니다
- v1은 시작<종료·겹침 검사가 없었습니다. v2는 DB CHECK(시작<종료, 0~1440)와 같은 요일 겹침 거부(반 행 잠금)
- v1은 담당 강사도 고쳤고 감사 기록이 없었습니다. v2는 관리자만, `class.schedule.add`·`class.schedule.remove` 기록
- v1은 회차를 요청이 올 때 만들었고 동시 요청에 중복 생성될 수 있었습니다(이번 범위 밖, 다음 세션 참고)

## 구현한 것
- 마이그레이션 `1796518355048_create-class-schedules`: `class_schedules`(id, classId FK CASCADE, weekday smallint 0~6, startMinute·endMinute smallint, createdAt), CHECK 2개, 인덱스 `(classId, weekday, startMinute)`. 로컬 `skb_v2_dev`에 반영, `db-types.ts` 다시 생성
- `lib/schedule.ts`(순수): `parseMinute`/`formatMinute`("24:00" 허용), `formatRange`, `sortSlots`(월요일부터), `slotsOverlap`(맞닿음은 허용), `summarizeSlots`("월·수 19:00–21:00, 토 10:00–12:00"), `findSubmitWindow(slots, {preEntry, grace}, now)` — 어제·오늘·내일(KST)을 모두 봐서 자정을 넘는 창도 계산
- `lib/schedule-schemas.ts`: 요일 여러 개(중복 제거), "HH:mm" → 분, 시작<종료(자정 넘는 수업 불가), 24:00 시작 불가
- `lib/class-schedules.ts`: `listClassSchedules`, `summarizeSchedules(classIds)`, `addSchedules`(반 `FOR UPDATE` → 보관 확인 → 겹침 확인 → 요일마다 INSERT → 감사 1건 → `updatedAt`), `removeSchedule`(classId 조건으로 다른 반 줄 차단)
- 화면
  - 반 상세 맨 위 "시간표" 카드: 설명에 "수업 시작 n분 전부터 끝난 뒤 m분까지 제출"(반 설정 값), 요일·시각 줄, 관리자만 줄마다 [지우기] + 아래 추가 칸(요일 토글 7개 + 시작·종료 `type="time"` + [추가]). 강사·보관된 반은 목록만. 시간표가 없으면 "시간표가 없으면 학생이 제출할 수 없습니다"
  - 반 목록: PC 표에 "시간표" 열, 모바일 카드에 "수업" 줄. 없으면 흐리게 "시간표 없음"
  - 변경 기록: "시간표를 추가했습니다 / 시간표에서 지웠습니다" + "시간 월·수 19:00–21:00"

## 요청 흐름 (시간표 추가)
| 순서 | 파일·함수 | Spring 비유 |
|---|---|---|
| 1 | `schedule-card.tsx` `AddScheduleForm`: 요일 체크박스(`name="weekdays"` 여러 개) + 시각 → `useActionState(addScheduleAction.bind(null, classId))` | 폼 + POST |
| 2 | `schedule-actions.ts` `addScheduleAction`: `requireAdmin` → `formData.getAll("weekdays")` → `addScheduleSchema` | `@PostMapping` + `@PreAuthorize` + `@Valid` |
| 3 | `lib/class-schedules.ts` `addSchedules`: 트랜잭션 → 반 `FOR UPDATE` → 보관·겹침 확인 → INSERT → `writeAuditLog` | `@Transactional` 서비스 + 비관적 잠금 |
| 4 | 성공: `refresh()` → 목록이 바뀌어 폼 `key`가 바뀌고 처음 상태로. 실패: 입력값과 오류를 돌려줘 다시 채움 | 리다이렉트 없는 폼 재표시 |

## 만들거나 고친 파일 (모두 Claude 작성)
| 파일 | 내용 |
|---|---|
| migrations/1796518355048_create-class-schedules.ts | 시간표 테이블 |
| src/lib/db-types.ts | `pnpm db:codegen`으로 다시 생성 |
| src/lib/schedule.ts, schedule.test.ts | 시간 계산 순수 함수와 KST 경계 테스트 |
| src/lib/schedule-schemas.ts, schedule-schemas.test.ts | 추가 폼 검증과 테스트 |
| src/lib/class-schedules.ts | 조회·추가·삭제 |
| src/lib/audit-log.ts | `class.schedule.add`·`remove` |
| src/app/teacher/dashboard/classes/[classId]/schedule-card.tsx, schedule-actions.ts | 시간표 카드와 Server Action |
| src/app/teacher/dashboard/classes/[classId]/page.tsx | 시간표 카드 넣기 |
| src/app/teacher/dashboard/classes/page.tsx | 시간표 열·줄, 스켈레톤 높이 |
| src/app/teacher/dashboard/audit-logs/audit-log-text.ts, audit-log-text.test.ts | 시간표 기록 문구 |
| CLAUDE.md | 휴강·보강 제외 |
| .claude/rules/permissions.md | 시간표는 관리자만 |

## 결정한 것
| 항목 | 결정 | 이유 |
|---|---|---|
| 휴강·보강 | 만들지 않음 | 사용자 결정. 실기 기록이 중심 |
| 시간표 수정 권한 | 관리자만, 강사는 보기 | 사용자 결정(Claude 추천). 반 설정과 같은 규칙 |
| 입력 방식 | 요일 여러 개 + 시각 한 번 → 요일마다 한 줄. 고칠 때는 지우고 다시 추가 | 사용자 결정(Claude 추천) |
| 하루 여러 시간대 | 허용, 겹치면 거부(맞닿음은 허용) | 사용자 결정(Claude 추천) |
| 시각 저장 | 하루 중 분(smallint), 자정 넘는 수업 불가 | 계산이 단순하고 v1 "HH:mm"에서 바로 옮길 수 있음 |
| 겹침 검사 위치 | 앱(반 행 `FOR UPDATE`) | DB 배제 제약은 `btree_gist` 확장이 필요해 피함 |
| 부분 추가 | 하지 않음(하나라도 겹치면 전부 거부) | 어떤 요일이 들어갔는지 헷갈리지 않게 |

## 새로 배운 개념
- `formData.getAll("weekdays")`: 같은 이름의 체크박스 여러 개를 배열로 받습니다(Spring의 `@RequestParam List<String>`)
- 자정 경계: 입장 허용·제출 유예 때문에 창이 전날·다음 날로 넘어갈 수 있어서, KST "어제·오늘·내일" 세 날의 시간표를 모두 봐야 합니다. 테스트는 `TZ=America/Los_Angeles`에서 돕니다
- `has-checked:` / `has-focus-visible:`(Tailwind 4): 숨긴 체크박스의 상태로 감싼 `label`을 꾸밉니다. 포커스 표시도 label에 보이게 했습니다
- `<legend>`는 `<fieldset>`의 첫 자식이어야 묶음 이름으로 읽힙니다(div 안에 두면 안 됨)

## 확인
- `pnpm typecheck`, `pnpm lint`, `pnpm build`: 통과 (Claude 실행)
- `pnpm test`: 8개 파일 58개 통과(시간 계산 12개, 폼 검증 6개, 기록 문구 1개 추가) (Claude 실행)
- `pnpm db:migrate`, `pnpm db:codegen`: 로컬 `skb_v2_dev`에 반영 (Claude 실행). 테스트 DB(`skb_v2_test`)에는 반영 안 함
- lib 함수 (Claude, 로컬 DB, 임시 tsx 스크립트, 임시 데이터 지움): 월·수 추가 → 수·금 20–22 겹침(수 19–21 알려 줌, 금도 안 들어감) → 수 21–22 맞닿음 추가, 요약 "월·수 19:00–21:00, 수 21:00–22:00", 다른 반 id로 삭제 → missing, 삭제 → 다시 삭제 missing, 보관 후 추가·삭제 archived, DB CHECK(종료<시작) 거부, 감사 기록 순서
- 브라우저 (Claude, Playwright, 이미 떠 있던 개발 서버 3000번, 임시 관리자·강사 계정, 끝난 뒤 반·기록·계정 삭제)
  - 1280px: 반 만들기 → 상세 빈 시간표 안내 → 월·수 19:00–21:00 추가 → 두 줄, 폼 초기화 → 수·금 20:00–22:00 → 겹침 오류, 입력값 유지 → 월 줄 지우기
  - 반 목록 "수 19:00–21:00", 다른 반 "시간표 없음"
  - 390px: 요일 버튼이 두 줄로 넘쳐서(일만 아래로) 모바일 7칸 격자로 고침 → 한 줄, 높이 44px, 가로 넘침 없음
  - 변경 기록(반 필터): 만들기·추가·지우기 3건 문구
  - 담당 강사 계정: 시간표는 보이고 "시간표 추가"·"지우기"는 없음, 반 목록 요약 보임
  - 콘솔 오류 0
- 확인 안 함: 768px, 키보드로 요일 토글 포커스 표시(코드만), 강사가 Server Action 직접 호출 시 거부(코드만), 동시 추가 잠금 경로, 보관된 반 화면(lib에서만)

## UI 개선 후보 (`/ui-polish`가 이어받음)
- [ ] 요일 토글(체크박스를 숨긴 label 버튼)이 이 카드에만 있는 모양. 다른 곳(필터 등)에서 또 쓰면 공통 컴포넌트로
- [ ] 반 목록 PC 표가 4열이 되어 "제출 시간" 문구("시작 10분 전 · 종료 10분 후")가 빽빽함. 시간표 열과 합칠지(예: "월·수 19:00–21:00 · 제출 −10/+10분")
- [ ] 반 목록 PC 스켈레톤이 아직 3열 모양
- [ ] 시간표 카드 [추가] 버튼 위치를 `md:mt-[26px]`로 라벨 높이만큼 내림. 라벨 높이가 바뀌면 어긋남
- [ ] 반 상세 카드가 4개(시간표·담당 강사·설정 2개)로 길어짐. design-guide 5장의 "반 안의 탭"(기록·학생·출석·설정)을 붙일 시점인지
- [ ] 이전 세션(2026-12-06-01 등)의 후보 그대로

## 남은 일 / 다음 세션에서 할 일
- [ ] 기본값 확인: CLAUDE.md는 "끝난 뒤 30분까지"인데 `gracePeriodMinutes` 기본값은 10(v1과 같음). 기본값을 30으로 바꿀지 사용자 확인
- [ ] 학생 명단과 PIN(다음 추천): 반에 학생 등록, PIN 해시, 보관된 반 거부
- [ ] 연습 과제(과정) 관리: 제출 폼의 과제 선택에 필요
- [ ] 학생 입장·제출 때 `findSubmitWindow`로 시간 창 확인. 회차를 따로 저장할지(출석 자동 퇴실에 필요), 동시 요청에 중복 생성되지 않게 할지 그때 정하기
- [ ] 테스트 DB에 마이그레이션 반영 방법과 DB 테스트 기반(세션 05부터 넘어옴)
- [ ] v1 이전 계획: v1 `class_schedules`("HH:mm" → 분, 행마다 preEntry·grace는 버림), `ScheduleException`은 옮기지 않음
- 이전 세션에서 넘어온 일(2026-12-06-01 목록 그대로)
