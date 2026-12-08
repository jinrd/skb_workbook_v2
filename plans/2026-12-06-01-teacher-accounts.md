# 2026-12-06 세션 01: 강사 계정 관리

## 목표
관리자(원장)가 화면에서 강사 계정을 만들고, 정지·해제하고, 비밀번호를 다시 정합니다(C3). 계정 작업도 변경 기록에 남깁니다.

## v1과 다른 점 (v1-reference 확인)
- v1에는 계정 화면·API가 없었습니다. CLI(`scripts/create-account.ts`) 하나로 만들었고, 같은 loginId로 다시 실행하면 이름·비밀번호·역할을 조용히 덮어썼습니다(upsert). 입력 검증도 없었습니다
- v1에는 정지·비밀번호 재설정·강사 목록·계정 감사 기록이 없었습니다
- v1 세션은 서명 쿠키(12시간)이고 DB를 다시 보지 않아서, 계정을 지우거나 역할을 바꿔도 최대 12시간 동안 이전 권한이 남았습니다. v2는 정지·재설정 때 세션 행을 지워 다음 요청부터 바로 끊깁니다

## 구현한 것
- `lib/staff-schemas.ts`: 이름(30자), 아이디(3~30자 영문·숫자·_ ., 소문자로 저장), 비밀번호(8~128자, trim 안 함). Better Auth 기본 규칙과 같게
- `lib/staff.ts` (모두 한 트랜잭션 + 감사 로그, Better Auth admin API를 부르지 않고 같은 테이블을 직접 씀)
  - `listStaff`: 원장 → 사용 중 강사 → 정지 강사, 담당 반 수(보관된 반 제외)
  - `getStaff`: 계정 + 담당 반(운영 중 먼저)
  - `createTeacher`: 아이디 중복 확인 → `user`(role user, email 자리값 `아이디@skb.local`) + `account`(credential, argon2) → `staff.create`. 동시 생성은 23505로 잡음
  - `setTeacherSuspended`: 조건부 UPDATE(`role='user' AND banned = 반대`) → 정지면 세션 삭제 → `staff.suspend`/`staff.unsuspend`. 결과 `changed | unchanged | unavailable`(관리자·없는 계정)
  - `resetTeacherPassword`: 강사 행 `FOR UPDATE` → 해시 갱신(없으면 account 생성) → 세션 삭제 → `staff.password.reset`
- 감사 종류 4개(`classId` NULL, details에 강사 id·이름, 만들기는 아이디). 비밀번호·해시는 넣지 않음
- 화면 (관리자만, 강사는 404)
  - `/teacher/dashboard/teachers`: PC 표(이름·아이디 / 담당 반 / 상태 / 추가한 날), 모바일 카드. 강사가 없으면 빈 상태 + [강사 추가]
  - `/teachers/new`: 계정 정보 카드(이름, 아이디, 처음 비밀번호). 실패해도 비밀번호는 다시 채우지 않음. 중복 아이디는 칸 오류
  - `/teachers/[userId]`: 정지·원장 안내, 담당 반 카드(반 상세 링크), 추가한 날, 비밀번호 재설정 카드(펼침 → 성공하면 닫고 안내), 정지 카드(반 보관과 같은 펼침 확인)/정지 풀기(바로). 원장 계정은 정보만
  - 사이드바 "관리"에 "강사"(`UserCog`), 모바일 하단 탭 4개
  - 반 상세 담당 강사 목록: 정지된 강사 이름 옆 "정지됨"
  - 변경 기록: 계정 기록 문구, "반" 열에 "강사 계정"(전에는 classId가 없으면 "삭제된 반"), 머리·빈 상태 문구

## 요청 흐름 (강사 정지)
| 순서 | 파일·함수 | Spring 비유 |
|---|---|---|
| 1 | `suspend-card.tsx` `SuspendConfirm`: [계정 정지] → 펼친 확인 → `<form action={suspendTeacherAction.bind(null, userId)}>` | 확인 화면 + POST 폼 |
| 2 | `[userId]/actions.ts` `setSuspended`: `requireAdmin` → userId Zod 확인 → `setTeacherSuspended` → `logger.info`(id만) → `refresh()` | `@PostMapping` + `@PreAuthorize` |
| 3 | `lib/staff.ts` `setTeacherSuspended`: 트랜잭션 → 조건부 UPDATE `RETURNING` → `DELETE session` → `writeAuditLog` | `@Transactional` 서비스 |
| 4 | 다음 요청: `getSession`이 세션 행을 못 찾음 → 로그인 화면. 다시 로그인하면 admin 플러그인 세션 생성 훅이 `BANNED_USER`(403) | Spring Security `UserDetails.isEnabled()` |

## 만들거나 고친 파일 (모두 Claude 작성)
| 파일 | 내용 |
|---|---|
| src/lib/staff-schemas.ts, staff-schemas.test.ts | 계정 입력 Zod 스키마와 테스트 |
| src/lib/staff.ts | 목록·상세·만들기·정지·비밀번호 재설정 |
| src/lib/audit-log.ts | `AuditEntry`에 `staff.*` 4종(classId null) |
| src/lib/class-teachers.ts | `ClassTeacher.suspended` |
| src/app/teacher/dashboard/teachers/page.tsx | 강사 목록 |
| src/app/teacher/dashboard/teachers/staff-form-fields.tsx | 글 칸 `TextField`(추가·재설정 공용) |
| src/app/teacher/dashboard/teachers/new/page.tsx, create-teacher-form.tsx, actions.ts | 강사 추가 |
| src/app/teacher/dashboard/teachers/[userId]/page.tsx, password-card.tsx, suspend-card.tsx, actions.ts | 강사 상세와 작업 |
| src/app/teacher/dashboard/nav-items.ts, staff-nav.tsx | "강사" 메뉴 |
| src/app/teacher/dashboard/classes/[classId]/teachers-card.tsx | "정지됨" 표시 |
| src/app/teacher/dashboard/audit-logs/page.tsx, audit-log-text.ts, audit-log-text.test.ts | 계정 기록 문구, "강사 계정" 열 |
| .claude/rules/permissions.md | 강사 계정 규칙 |
| .claude/design/design-guide.md | 5장: 강사 계정 화면 |

## 결정한 것
| 항목 | 결정 | 이유 |
|---|---|---|
| 기능 고르기 | 강사 계정 관리 | 사용자 결정(Claude 추천) |
| 범위 | 목록·추가·정지/해제·관리자 비밀번호 재설정. 본인 비밀번호 변경은 다음 | 사용자 결정(Claude 추천). 이메일이 없어 잊으면 원장이 재설정해야 함 |
| 관리자 계정 | 화면에서는 강사만 만듦. 관리자는 스크립트로만, 화면에서 정지·재설정 안 함 | 사용자 결정(Claude 추천). 실수로 전체 권한 계정이 생기지 않게 |
| 정지와 담당 | 담당 반은 그대로, 반 화면에 "정지됨". 계정 삭제는 만들지 않음 | 사용자 결정(Claude 추천) |
| 변경 기록 "반" 열 | "강사 계정"으로 표시, 필터는 그대로 | 사용자 결정(Claude 추천) |
| Better Auth API 대신 직접 쿼리 | 작업과 감사 로그를 한 트랜잭션으로 묶기 위해 | `data-safety.md`. 테이블 모양은 1.7.28 `admin` 플러그인 소스(`createUser`, `banUser`, `setUserPassword`)를 읽고 맞춤 |
| 정지·재설정 시 세션 삭제 | 둘 다 지움 | Better Auth `banUser`도 세션을 지움. 재설정은 잃어버린 기기 대비 |

## 새로 배운 개념
- Better Auth `admin` 플러그인의 정지는 `user.banned` 칸 + 세션 생성 훅(`databaseHooks.session.create.before`)입니다. 훅이 DB 값을 보므로, 직접 쿼리로 `banned`를 바꿔도 로그인이 막힙니다(소스 `plugins/admin/admin.mjs`)
- Better Auth `username` 플러그인은 로그인할 때 아이디를 소문자로 바꿔 찾습니다. 직접 넣을 때도 소문자로 저장해야 합니다
- `cookieCache`를 켜지 않았으므로 `getSession`이 요청마다 세션 행을 봅니다. 그래서 세션 행을 지우면 바로 로그아웃됩니다(켜면 캐시 시간만큼 늦어짐)
- `useActionState`에 넘기는 함수 안에서 성공했을 때 `setOpen(false)`를 부르면, 칸이 사라지면서 입력한 비밀번호도 함께 사라집니다(effect가 필요 없음)

## 확인
- `pnpm typecheck`, `pnpm lint`, `pnpm build`: 통과 (Claude 실행)
- `pnpm test`: 6개 파일 39개 통과(스키마 5개, 계정 기록 문구 2개 추가) (Claude 실행)
- lib 함수 (Claude, 로컬 `skb_v2_dev`, 임시 tsx 스크립트, 임시 데이터는 지움): 만들기 → 같은 아이디 `username_taken`, account credential·해시 검증, 담당 지정 후 목록 1개 반, 정지 changed → 다시 unchanged, 세션 0, 담당 목록 `suspended: true`, 지정 후보에서 빠짐, 해제 changed, 관리자 정지 unavailable·재설정 false, 없는 계정 unavailable, 재설정 후 새 비밀번호 검증·세션 0, 감사 기록 순서와 `classId` null. (두 번째 실행에서 출력을 `head`로 끊어 정리가 안 돼, 따로 지우고 0건 확인)
- 브라우저 (Claude, Playwright, 이미 떠 있던 개발 서버 3000번, 임시 관리자 계정, 끝난 뒤 임시 계정·기록 삭제)
  - 1280px: 목록 표, 강사 추가에서 대소문자만 다른 기존 아이디 → 칸 오류·포커스·비밀번호 칸 비움, 올바른 값 → 상세로 이동
  - 비밀번호 재설정: 짧은 값은 브라우저 `minLength`가 막음, 바꾸면 칸 닫히고 안내. HTTP 로그인: 예전 비밀번호 401, 새 비밀번호 200
  - 정지: 확인 펼침 → 정지하기 → 안내·"정지 풀기" 카드. 그 강사의 기존 세션 `get-session` null, 다시 로그인 403 `BANNED_USER`. 정지 풀기
  - 변경 기록: 4건, "반" 열 "강사 계정", 시각 KST
  - 강사 계정으로 `teachers`, `teachers/new`, `teachers/[id]` → 찾을 수 없음 화면(스트리밍이라 HTTP 200, 기존 화면과 같음)
  - 390px 목록·상세(정지 확인 펼침): 가로 넘침 없음
  - 로딩 중 목록 제목 "강사"가 권한 확인 전에 보여서 스켈레톤으로 바꿈
- 확인 안 함: 반 상세의 "정지됨" 표시(화면, lib에서만 확인), 768px, 강사가 Server Action 직접 호출 시 거부(코드만), 동시 생성 23505 경로, 테스트 DB 반영 없음(마이그레이션 없음)

## UI 개선 후보 (`/ui-polish`가 이어받음)
- [ ] `FormCard`·`FormNotice`·`ResetOnLeave`·`useFieldErrors`를 강사 화면이 `classes/class-form-fields.tsx`에서 가져다 씀. 두 번째로 쓰는 곳이 생겼으니 `src/components/ui/`(폼 공용)로 옮길지
- [ ] `TextField`(라벨 위·길이 안내 오른쪽 글 칸)가 `ClassInfoFields`의 칸과 같은 모양을 따로 그림. 공통 컴포넌트로 합칠지
- [ ] 상태 표시("정지됨", "원장", "보관됨")가 글자 색만 다른 인라인 텍스트. 공통 상태 배지를 만들지
- [ ] PC 표 hover 때 칸 사이에 세로 경계처럼 보이는 줄(캡처에서 봄, 반 목록 표도 같은지 확인)
- [ ] 강사 상세: 비밀번호를 바꾼 뒤 안내가 정지·해제 뒤에도 남음. 일정 시간 뒤 지우거나 다른 작업 때 지울지
- [ ] 강사 상세: 재설정 칸과 정지 확인을 함께 펼치면 주요 버튼이 두 개
- [ ] 강사 상세 머리 설명이 "아이디 kim01" 한 줄뿐. 상태(사용 중/정지됨)를 머리에 둘지
- [ ] 이전 세션(03, 05, 06)의 후보 그대로

## 남은 일 / 다음 세션에서 할 일
- [ ] 본인 비밀번호 변경(강사·관리자). Better Auth `changePassword`(HTTP, 시도 제한) 또는 직접 쿼리 + 감사 기록 중 고르기
- [ ] 관리자 계정 비밀번호 재설정 방법: 지금 `staff:create`는 기존 계정이면 실패함. 관리 스크립트에 재설정 명령을 둘지
- [ ] 관리 페이지(`/new`) 탭 제목·뒤로 링크가 강사에게도 보임(`classes/new`, `teachers/new` 모두 metadata가 정적). 권한 확인 뒤 `generateMetadata`로 바꿀지
- [ ] 학생 기능을 만들 때(세션 06에서 넘어옴): 보관된 반 입장·제출 거부, 회차 자동 열기 제외, QR 토큰 처리(C5)
- [ ] DB 테스트 기반(테스트 DB 마이그레이션). `createTeacher`·`setTeacherSuspended`·`resetTeacherPassword`도 자동 테스트로
- [ ] 브라우저 확인(세션 03에서 넘어옴): 담당 강사 화면, 강사 읽기 전용, 해제 후 404, 보관된 반 강사 보기, 반 상세 "정지됨"
- [ ] v1 이전 계획: v1 `teachers`(loginId, ADMIN/TEACHER) → v2 `user`·`account`. loginId를 소문자로 바꿀 때 겹치는지, email 자리값
- 이전 세션에서 넘어온 일(2026-12-05-06 목록 그대로)
