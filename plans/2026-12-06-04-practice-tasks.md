# 2026-12-06 세션 04: 연습 과제 관리

## 목표
반마다 학생이 제출할 때 고르는 연습 과제 목록을 만들고, 고치고, 숨기고, 순서를 정합니다. 학생 제출 기능보다 먼저 있어야 합니다.

## 구현한 것
- `practice_tasks` 테이블: `id`, `classId`, `name`, `sortOrder`, `hiddenAt`, `createdAt`, `updatedAt`.
  - v1 `practice_goals`에 해당하는 테이블입니다.
  - 같은 반 안에서 이름이 겹치지 않게 UNIQUE(classId, name)을 걸었습니다. 숨긴 과제도 포함됩니다.
  - 이름은 1~40자로 CHECK합니다.
- 반 안의 탭이 **학생 · 과제 · 설정** 세 개가 되었습니다. 과제 탭 주소는 `/teacher/dashboard/classes/[classId]/tasks`입니다.
- 과제 탭에서 하는 일:
  - 보이는 과제를 번호 순서대로 봅니다. 학생 화면에 나올 순서입니다.
  - [위로][아래로]로 순서를 바꿉니다. 맨 위·맨 아래에서는 해당 버튼이 꺼집니다.
  - [이름 고치기]는 그 줄 아래에 펼칩니다. 오류가 나도 입력한 이름이 남습니다.
  - [숨기기]는 바로 숨깁니다. 다시 살릴 수 있어서 확인을 묻지 않습니다.
  - "과제 추가" 카드에서 추가합니다. 새 과제는 맨 아래에 붙습니다.
  - "숨긴 과제 N개" 목록에서 [다시 쓰기]를 누르면 맨 아래로 돌아옵니다.
  - 보관된 반은 보기만 합니다.
- 이름 겹침 안내는 두 가지입니다.
  - 보이는 과제와 겹칠 때: "이 반에 같은 이름의 과제가 있습니다."
  - 숨긴 과제와 겹칠 때: "숨긴 과제에서 다시 쓰세요"라고 안내합니다.
  - 이름은 학생 이름과 같은 규칙(NFC, 공백 정리)으로 비교합니다. 공통 함수 `src/lib/names.ts`로 뺐습니다.
- 모든 작업은 반 행을 `FOR UPDATE`로 잠근 트랜잭션 안에서 확인합니다: 반이 있는지, 보관됐는지, 과제가 이 반 것인지.
- 변경 기록 종류를 넷 추가했습니다.
  - `class.task.add`, `class.task.hide`, `class.task.unhide`: 과제 id와 그때 이름을 남깁니다.
  - `class.task.rename`: 이전 이름과 새 이름을 남깁니다.
  - 순서 바꾸기는 기록하지 않습니다.

## 만들거나 고친 파일
| 파일 | 작성 | 내용 |
|---|---|---|
| migrations/1796519763005_create-practice-tasks.ts | Claude | practice_tasks, UNIQUE 인덱스 |
| src/lib/db-types.ts | Claude(codegen) | 새 테이블 타입 |
| src/lib/names.ts | Claude | 이름 정리 공통 함수 |
| src/lib/student-schemas.ts | Claude | `normalizeStudentName`이 names.ts를 쓰게 함 |
| src/lib/task-schemas.ts, .test.ts | Claude | 과제 이름·이동 방향 스키마 |
| src/lib/practice-tasks.ts | Claude | 목록, 추가, 이름 바꾸기, 숨기기·다시 쓰기, 순서 이동 |
| src/lib/audit-log.ts | Claude | 과제 기록 종류 |
| src/app/teacher/dashboard/audit-logs/audit-log-text.ts, .test.ts, page.tsx | Claude | 과제 기록 문구 |
| src/app/teacher/dashboard/classes/[classId]/class-tabs.tsx | Claude | "과제" 탭 |
| src/app/teacher/dashboard/classes/[classId]/tasks/{page.tsx, task-list.tsx, actions.ts} | Claude | 과제 탭 화면과 Server Action(`requireClassAccess`) |
| .claude/rules/permissions.md | Claude | 과제 권한 결정 |
| .claude/rules/ui.md, .claude/skills/next-plan/SKILL.md | Claude | UI 스킬은 `/ui-polish`에서만 쓴다는 사용자 결정 |

## 새로 배운 개념
- React 19는 form action이 끝나면 폼을 초기값(`defaultValue`)으로 되돌립니다. 실패했을 때 입력값을 남기려면 서버가 그 값을 돌려주고, 그 값을 `defaultValue`로 써야 합니다. 이름 고치기 칸에서 겪었습니다.
- 순서는 바뀐 두 줄만 고치지 않고, 보이는 과제 전체를 1부터 다시 매깁니다. 그러면 값이 겹치거나 빈 번호가 생겨도 다음 이동에서 바로잡힙니다.

## 확인
- `pnpm lint`: 통과
- `pnpm typecheck`: 통과
- `pnpm test`: 통과(10개 파일, 66개 테스트)
- `pnpm build`: 통과
- 로컬 dev DB 스크립트(임시 데이터를 만든 뒤 지움)
  - 같은 반에서 이름이 겹치면 거부하고, 다른 반에서는 허용합니다.
  - 맨 위에서 위로, 맨 아래에서 아래로 옮기면 `unchanged`입니다.
  - 다른 반 과제 id로 이동·이름 바꾸기·숨기기를 시도하면 `missing`입니다.
  - 이름 바꾸기: 같은 이름이면 `unchanged`, 겹치면 `name_taken`, 숨긴 과제와 겹치면 `name_hidden`입니다.
  - 숨기기를 두 번 하면 두 번째는 `unchanged`이고 기록도 한 번만 남습니다.
  - 숨긴 과제는 이동할 수 없고(`missing`), 다시 쓰면 맨 아래로 갑니다.
  - 보관된 반에서는 모든 작업이 `archived`입니다.
  - 감사 로그의 details가 기대한 모양으로 남습니다.
- 브라우저(관리자, PC 1280, 모바일 390)
  - 추가, 공백만 다른 이름 거부, 순서 이동, 숨기기, 숨긴 이름과 겹칠 때 안내, 이름 바꾸기, 다시 쓰기
  - 모바일에서 버튼 글자가 두 줄로 꺾이던 문제를 `whitespace-nowrap`으로 고쳤습니다.
  - 콘솔 경고와 오류 0건
- 확인 안 함:
  - 담당 강사 계정으로 본 화면
  - 변경 기록 화면에 과제 기록이 보이는 모습(문구는 단위 테스트로만 확인)
- 이 프로젝트에는 prettier 같은 코드 정렬 도구가 없습니다. 앞선 세션의 정렬 명령은 실제로 돌지 않았습니다. 코드 모양은 eslint만 확인합니다.
- 임시 반·계정은 모두 지웠습니다(남은 0건).

## 결정한 것
- 과제 관리: 관리자와 그 반 담당 강사(사용자 결정)
- 순서: 직접 정한 순서, [위로][아래로] 버튼(사용자 결정)
- 없애기: 숨기기와 다시 쓰기만 합니다. 실제로 지우지 않습니다(사용자 결정).
- 기록은 과제 id로 묶습니다. 이름을 바꾸면 지난 기록도 새 이름으로 보입니다(Claude 추천, v1의 화면마다 합계가 달랐던 문제를 피함). 제출 기능을 만들 때 지킬 규칙입니다.
- 순서 바꾸기는 감사 로그에 남기지 않습니다(Claude 판단).
- UI 관련 스킬(frontend-design, ui-ux-pro-max)은 `/ui-polish`에서만 씁니다. `/next-plan` 중에는 쓰지 않습니다(사용자 결정). ui.md와 next-plan 스킬에 반영했습니다.

## 남은 일 / 다음 세션에서 할 일
- [ ] 학생 입장(반 QR → 이름 + PIN → 학생 세션)
  - `findSubmitWindow`, 등록 여부와 `removedAt` 확인, PIN 시도 제한, 보관된 반 차단
- [ ] 연습 제출(과제 선택, 연습 시간, 메모, 사진)
  - 보이는 과제만 고를 수 있게 하고, 서버에서 과제가 이 반 것이며 숨기지 않았는지 다시 확인합니다.
- [ ] 입실 기록과 수업이 끝날 때 자동 퇴실
- [ ] 학생 이름 고치기, 여러 명 한 번에 등록
- [ ] 본인 비밀번호 변경, 관리자 비밀번호 재설정 스크립트
- [ ] 테스트 DB 마이그레이션과 DB 테스트 기반
- [ ] 코드 정렬 도구(prettier 등)를 넣을지 정하기. tech-stack.md에 없는 항목이라 사용자 결정이 필요합니다.
- [ ] v1 데이터 이전 계획(`practice_goals` → `practice_tasks`; `isActive=false`는 `hiddenAt`, 순서는 `createdAt` 순)

## UI 개선 후보
- 아이콘만 있는 버튼(44px 정사각형)을 `btn-secondary size-11 px-0`으로 만들었습니다. 공통 클래스(`btn-icon`)로 만들지 정해야 합니다.
- 줄마다 반복되는 [이름 고치기][숨기기](과제)와 [PIN 재설정][빼기](학생) 버튼은 화면 읽기 프로그램에서 어느 줄의 버튼인지 구분되지 않습니다. 대상 이름이 들어간 접근성 이름이 필요합니다.
- 모바일 과제 줄은 버튼 넷이 이름 아래 한 줄을 차지합니다. 더 보기 메뉴로 줄이는 방안을 검토합니다.
- 반 목록 표에 과제 수·학생 수 열이 없습니다.
- 반 안의 탭 순서(학생·과제·설정)와, 반 목록에서 들어갈 때 기본 탭(지금은 설정)을 정해야 합니다.
- 앞 세션의 후보도 남아 있습니다: `/new` 탭 제목, 반 목록 PC 스켈레톤 열 수, 사이드바의 담당 반 목록, "다른 반 학생 넣기" 검색.
