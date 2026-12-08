# 2026-12-06 세션 03: 학생 명단과 PIN

## 목표
반마다 학생 명단을 두고, 학생 PIN(숫자 4자리)을 해시로 저장합니다. 학생 입장(반 QR + 이름 + PIN)의 바탕이 됩니다. 함께 CLAUDE.md의 입장 허용·제출 유예 기본값을 10분으로 고쳤습니다.

## 구현한 것
- `students`(이름, `pinHash` argon2)와 `class_students`(반–학생, `enrolledAt`, `removedAt`) 테이블. v1 `Student`·`Enrollment`와 같은 구조라 v1 해시를 그대로 옮길 수 있습니다.
- 반 안의 탭 "학생 / 설정". 기존 반 상세 화면이 "설정" 탭이 되었습니다.
- 학생 탭(`/teacher/dashboard/classes/[classId]/students`)
  - 명단: 이름순, 이름과 등록일
  - 새 학생 등록: 이름과 PIN 숫자 4자리
  - 다른 반 학생 넣기: 선택 목록에 이름과 지금 반을 함께 보여 줌. 관리자는 모든 학생, 강사는 자기 담당 반 학생만 고를 수 있음. 뺐던 학생도 다시 넣을 수 있음
  - 한 줄씩 PIN 재설정, 반에서 빼기. 둘 다 그 줄 아래에 펼쳐서 확인함
  - 보관된 반은 명단을 보기만 함
- 같은 반에 같은 이름이 있으면 등록을 거부합니다. 앞뒤 공백, 연속 공백, 자모가 나뉜 한글(NFC 정규화)도 같은 이름으로 봅니다. 반 행을 `FOR UPDATE`로 잠근 트랜잭션 안에서 확인합니다.
- 학생은 지우지 않습니다. `class_students.studentId`는 `ON DELETE RESTRICT`로 걸어 DB에서도 막습니다.
- 변경 기록 종류를 셋 추가했습니다: `class.student.add`(새 학생인지 함께 기록), `class.student.remove`, `class.student.pin.reset`.
  - details에는 학생 id만 남깁니다.
  - 변경 기록 화면은 id로 지금 학생 이름을 찾아 보여 주고, 이름을 찾지 못하면 "알 수 없는 학생"으로 보여 줍니다.
- 앱 로그(pino)에도 학생 이름과 PIN을 남기지 않고 id만 씁니다.

## 만들거나 고친 파일
| 파일 | 작성 | 내용 |
|---|---|---|
| migrations/1796518940683_create-students.ts | Claude | students, class_students, 인덱스 |
| src/lib/db-types.ts | Claude(codegen) | 새 테이블 타입 |
| src/lib/student-schemas.ts, .test.ts | Claude | 이름 정규화, PIN·새 학생 스키마 |
| src/lib/students.ts | Claude | 명단 조회, 불러오기 후보(세션 범위), 등록·불러오기·빼기·PIN 재설정(트랜잭션 + 감사 로그) |
| src/lib/audit-log.ts | Claude | 학생 기록 종류, 목록에 학생 이름 join |
| src/app/teacher/dashboard/audit-logs/audit-log-text.ts, .test.ts, page.tsx | Claude | 학생 기록 문구, 설명 문구 |
| src/app/teacher/dashboard/classes/[classId]/class-tabs.tsx | Claude | 반 안의 탭 |
| src/app/teacher/dashboard/classes/[classId]/page.tsx | Claude | 탭 삽입 |
| src/app/teacher/dashboard/classes/[classId]/students/{page.tsx, roster.tsx, actions.ts} | Claude | 학생 탭 화면과 Server Action(`requireClassAccess`) |
| CLAUDE.md | Claude | 입장 허용·제출 유예 기본값 10분 |
| .claude/rules/permissions.md | Claude | 명단 권한 결정 |
| .claude/design/design-guide.md | Claude | 5장: 반 안의 탭, 명단 줄 펼침 |

## 새로 배운 개념
- Kysely `onConflict(...).doUpdateSet(...)`: 뺐던 학생을 다시 넣을 때, 같은 행의 `removedAt`을 비우는 upsert로 씁니다.
- jsonb 값으로 join하기: `"details"->>'studentId'`로 감사 로그에서 지금 학생 이름을 찾습니다.
- typedRoutes: `Link href`에 동적으로 만든 문자열을 넘기면 타입 오류가 납니다. `as Route`로 알려 줍니다.

## 확인
- `pnpm typecheck`: 통과
- `pnpm lint`: 통과
- `pnpm test`: 통과(9개 파일, 63개 테스트)
- `pnpm build`: 통과
- 로컬 dev DB 스크립트(임시 데이터를 만든 뒤 지움)
  - 같은 반 동명이인은 거부, 다른 반 동명이인은 허용
  - 강사 T2는 담당하지 않는 반의 학생을 후보로 보지 못하고, 넣으려 하면 `unavailable`
  - 넣기를 반복하면 `already`. 빼기 → 다시 넣기를 해도 행은 1개
  - 이 반에 없는 학생의 PIN 재설정은 `missing`
  - PIN을 바꾸면 새 PIN은 검증되고 옛 PIN은 실패. 해시는 argon2
  - 보관된 반에서는 등록·빼기·PIN이 모두 `archived`
  - 학생 DELETE는 FK 23503으로 막힘
  - 감사 로그 기록과 학생 이름 join이 맞게 나옴
- 브라우저(관리자, PC 1280, 모바일 390)
  - 빈 상태가 보임
  - 등록됨
  - 공백이 섞인 같은 이름은 거부되고 이름 칸으로 포커스가 감. PIN 칸은 비워짐
  - PIN 재설정 후 안내가 보임
  - 빼기 확인을 펼친 뒤 뺌 → 빈 상태로 돌아가고, 뺀 학생이 불러오기 후보에 나타남
- 사용자가 직접 확인함(2026-12-06): 강사 계정으로 본 화면, "다른 반 학생 넣기" 브라우저 제출, 학생이 있을 때의 모바일 줄 모양. 잘 동작한다고 알려 줌
- 임시 반·학생·계정은 모두 지웠습니다(남은 0건).

## 결정한 것
- 명단 관리: 관리자와 그 반 담당 강사(사용자 결정)
- 학생 하나를 여러 반에 등록하고, PIN은 학생마다 하나(사용자 결정)
- PIN은 강사가 숫자 4자리를 입력. 저장한 뒤에는 다시 볼 수 없음(사용자 결정)
- 같은 반 동명이인 금지. "김민지B"처럼 구분해 입력(사용자 결정)
- 학생은 지우지 않음. 반에서 빼면 `removedAt`만 채움(출석 1년 보관 규칙)
- 강사는 자기 담당 반 학생만 불러올 수 있고, 다른 반 학생 목록은 보이지 않음(Claude 추천. v1은 모든 학생이 보여 문제였음)

## 남은 일 / 다음 세션에서 할 일
- [ ] 연습 과제 관리(반별 과제 목록)
- [ ] 학생 입장(반 QR → 이름 + PIN → 세션)
  - `findSubmitWindow`, 등록 여부와 `removedAt` 확인, PIN 시도 제한, 보관된 반 차단
- [ ] 입실 기록과 수업 끝 자동 퇴실
- [ ] 학생 이름 고치기(지금은 없음, 감사 로그 필요)
- [ ] 여러 명 한 번에 등록(줄마다 이름,PIN 붙여넣기)
- [ ] 본인 비밀번호 변경, 관리자 비밀번호 재설정 스크립트
- [ ] 테스트 DB 마이그레이션과 DB 테스트 기반(students 함수 테스트를 옮길 곳)
- [ ] v1 데이터 이전 계획(Student·Enrollment → students·class_students, droppedAt → removedAt)

## UI 개선 후보
- 반 목록 표에 학생 수 열이 없습니다.
- 사이드바 "반" 아래 담당 반 목록이 아직 없습니다(5장 결정).
- 반 상세("설정" 탭)의 탭 제목과 페이지 제목 배치를 학생 탭과 맞춰야 합니다. 설정 탭에는 학생 수 설명이 없습니다.
- "다른 반 학생 넣기"는 학생이 많아지면 `select`로 고르기 어렵습니다. 검색할 수 있는 칸이 필요합니다.
- 앞 세션의 후보는 아직 남아 있습니다(`/new` 탭 제목, 반 목록 PC 스켈레톤 열 수).
