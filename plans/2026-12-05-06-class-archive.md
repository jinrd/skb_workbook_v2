# 2026-12-05 세션 06: 반 보관

## 목표
관리자가 반을 보관하고 해제합니다. 보관된 반은 지우지 않고 읽기 전용으로 남겨, 출석·제출 기록과 변경 기록이 그대로 남게 합니다.

## v1과 다른 점 (v1-reference 확인)
- v1은 "종료" 버튼 하나로, 제출이 있으면 `isActive=false`, 없으면 반을 **실제로 삭제**했습니다. 삭제하면 출석까지 Cascade로 지워졌습니다(`api/teacher/classes/[classId]/route.ts:188-211`). v2는 삭제하지 않고 보관만 합니다
- v1은 담당 강사도 종료·삭제·재활성화(PUT `isActive`)를 할 수 있었습니다. v2는 관리자만 합니다
- v1에는 다시 활성화하는 화면과 감사 로그가 없었습니다. v2는 "보관 해제" 버튼과 `class.archive`·`class.unarchive` 기록이 있습니다
- v1은 같은 동작을 "종료/비활성/ARCHIVED"로 섞어 불렀습니다. v2는 "보관" 하나로 씁니다
- v1과 같은 점: 비활성 반의 기록 조회·Excel은 막지 않고 학생 입장·제출만 막음

## 구현한 것
- `lib/classes.ts`
  - `listClasses(session, "active" | "archived")`(기존 `listActiveClasses`를 넓힘), `countClasses(session)`(`count(*) FILTER`로 한 번에), 강사 담당 반 조건은 `classesQuery`로 한 곳에
  - `setClassArchived(classId, archived, actor)`: `UPDATE … WHERE archivedAt IS (NOT) NULL RETURNING` + 감사 로그, 한 트랜잭션. 상태가 실제로 바뀐 때만 기록(두 번 눌러도 한 번)
  - `updateClass`가 `"updated" | "unchanged" | "archived" | "missing"`을 돌려줍니다. 잠근 행이 보관된 반이면 고치지 않습니다
- `[classId]/archive-actions.ts`: `archiveClassAction`, `unarchiveClassAction`(`requireAdmin` → 반 존재 확인 → `setClassArchived` → `refresh()`)
- 담당 강사 액션: 보관된 반이면 추가는 "보관된 반은 담당 강사를 바꿀 수 없습니다.", 해제는 아무것도 하지 않음
- 반 수정 액션: 보관된 반이면 "보관된 반은 고칠 수 없습니다. 보관을 해제한 뒤 고치세요."
- 화면
  - 반 목록: 보관된 반이 있으면 `[운영 중 n] [보관됨 m]` 전환(`?view=archived`, 잘못된 값은 운영 중). 보관된 반은 이름 아래 "2026-12-05 보관"(KST). 보관됨 빈 상태. "반 만들기"는 운영 중 쪽에만
  - 반 상세(보관된 반): 위에 "YYYY-MM-DD에 보관된 반입니다. 기록은 볼 수 있지만 고칠 수 없습니다." "반 수정" 버튼과 담당 강사 추가·해제는 숨김. 강사도 담당 반이면 봄
  - 반 상세 맨 아래(관리자): 운영 중이면 "반 보관" 카드 → 누르면 그 자리에서 달라지는 점 4가지 + [취소][보관하기], 보관된 반이면 "보관 해제" 카드(확인 없이 바로). `ResetOnLeave`로 떠나면 접힌 상태로
  - 반 수정 주소로 보관된 반에 직접 오면 폼 대신 안내
  - 변경 기록: 반 선택지에 보관된 반을 "(보관됨)"과 함께 넣음, "반을 보관했습니다"·"반 보관을 해제했습니다" 문구

## 요청 흐름 (보관하기)
| 순서 | 파일·함수 | Spring 비유 |
|---|---|---|
| 1 | `archive-card.tsx` `ArchiveConfirm`: [반 보관] → 펼친 확인 → `<form action={archiveClassAction.bind(null, classId)}>` | 확인 화면 + POST 폼 |
| 2 | `archive-actions.ts` `setArchived`: `requireAdmin` → `getClassDetail` → `setClassArchived` → `logger.info` → `refresh()` | `@PostMapping` + `@PreAuthorize` |
| 3 | `lib/classes.ts` `setClassArchived`: 트랜잭션 → 조건부 UPDATE `RETURNING` → `writeAuditLog` | `@Transactional` 서비스 |

## 만들거나 고친 파일 (모두 Claude 작성)
| 파일 | 내용 |
|---|---|
| src/lib/classes.ts | `listClasses`, `countClasses`, `classesQuery`, `setClassArchived`, `updateClass` 결과 4가지, `ClassListItem.archivedAt` |
| src/lib/audit-log.ts | `AuditEntry`에 `class.archive`·`class.unarchive` |
| src/app/teacher/dashboard/classes/page.tsx | 운영 중/보관됨 전환, 보관 날짜, 보관됨 빈 상태 |
| src/app/teacher/dashboard/classes/[classId]/page.tsx | 보관 안내, 버튼·담당 강사 칸 숨김, 보관 카드 |
| src/app/teacher/dashboard/classes/[classId]/archive-card.tsx | 보관(펼침 확인)·해제 카드 |
| src/app/teacher/dashboard/classes/[classId]/archive-actions.ts | 보관·해제 Server Action |
| src/app/teacher/dashboard/classes/[classId]/teacher-actions.ts | 보관된 반 거부 |
| src/app/teacher/dashboard/classes/[classId]/edit/actions.ts, edit/page.tsx | 보관된 반 거부·안내 |
| src/app/teacher/dashboard/audit-logs/page.tsx, audit-log-text.ts, audit-log-text.test.ts | 보관된 반 선택지, 보관 문구와 테스트 |
| .claude/rules/permissions.md | 보관된 반 규칙 |
| .claude/design/design-guide.md | 5장: 펼침 확인, 운영 중/보관됨 전환 |

## 결정한 것
| 항목 | 결정 | 이유 |
|---|---|---|
| 기능 고르기 | 반 보관 | 사용자 결정(Claude 추천) |
| 강사의 보관된 반 | 보관됨에서 읽기 전용으로 봄 | 사용자 결정(Claude 추천). 지난 기록 확인·월말 내보내기에 필요 |
| 보관 버튼 | 반 상세 맨 아래 + 그 자리 펼침 확인 | 사용자 결정(Claude 추천). 브라우저 확인창은 쓰지 않음 |
| 삭제 | 만들지 않음 | 출석 1년 보관(`data-safety.md`). v1은 삭제 시 출석이 함께 지워졌음 |
| 보관된 반에서 막는 것 | 정보·설정 수정, 담당 강사 변경(서버 거부), 학생 입장·제출(학생 기능 때) | `permissions.md`에 반영 |
| 용어 | "보관" 하나 | v1의 종료/비활성/ARCHIVED 혼용을 피함 |

## 새로 배운 개념
- `count(*) FILTER (WHERE …)`: 조건별 개수를 한 쿼리로. Kysely `eb.fn.countAll().filterWhere(…)`. Postgres `count`는 bigint라 node-postgres가 문자열로 돌려주므로 `Number()`로 바꿉니다
- 조건부 `UPDATE … WHERE archivedAt IS NULL RETURNING id`: "지금 상태가 이럴 때만 바꾸기"를 한 문장으로. 돌아온 행이 없으면 이미 그 상태입니다(중복 클릭에도 기록이 한 번)
- 공통 조회 시작점(`classesQuery`)을 함수로 빼서, 강사 담당 반 조건을 목록과 개수가 같이 씁니다. 화면마다 권한 조건을 복사하지 않습니다
- 결과를 `boolean` 대신 문자열 유니온으로 돌려주면, 호출하는 쪽이 이유(보관됨/없음/변경 없음)별로 다르게 처리할 수 있고 빠뜨리면 타입 검사가 잡습니다

## 확인
- `pnpm typecheck`, `pnpm lint`, `pnpm build`: 통과 (Claude 실행)
- `pnpm test`: 5개 파일 32개 통과(보관 문구 1개 추가) (Claude 실행)
- lib 함수 (Claude, 로컬 `skb_v2_dev`에서 임시 tsx 스크립트, 임시 데이터는 지움): 강사의 운영 중/보관됨 목록과 개수가 보관 전후로 바뀜, 보관 true → 다시 false, 보관된 반 수정 → "archived", 보관 후에도 강사 접근 가능, 해제 true → 다시 false, 해제 후 수정 → "updated", 없는 반 → "missing", 기록은 create·archive·unarchive·update 4건
- 브라우저 (Claude, Playwright, 임시 관리자 계정, 끝난 뒤 임시 반·기록·계정 삭제):
  - 1280px: 반 만들기 → 상세 맨 아래 [반 보관] → 펼침 확인 → [보관하기] → 안내 표시, "반 수정"·"강사 추가" 사라짐, "보관 해제" 카드
  - 보관된 반 수정 주소: 폼 없이 안내
  - 반 목록 `?view=archived`: "운영 중 5 / 보관됨 1", "2026-12-05 보관"
  - 390px 보관된 반 상세: 가로 넘침 없음
  - [보관 해제] → 안내 사라지고 "반 수정" 다시 나옴. 변경 기록에 해제·보관·만들기 3건
  - 콘솔 오류 0
- 확인 안 함: 강사 계정으로 보관된 반 보기(lib에서만 확인), 768px, 키보드로 펼침 확인 포커스 이동, 보관된 반에 담당 강사 추가 액션 직접 호출 거부(코드만), 테스트 DB 반영 없음(마이그레이션 없음)

## UI 개선 후보 (`/ui-polish`가 이어받음)
- [ ] 반 목록 보관됨 쪽: 머리 설명 "1개 반"과 전환의 "보관됨 1"이 겹침. 전환이 보일 때는 설명을 없앨지
- [ ] 운영 중/보관됨 전환이 반 목록 안에서만 쓰는 모양. 두 번째로 쓰는 곳이 생기면 공통 컴포넌트(세그먼트 링크)로
- [ ] 보관된 반 표·카드: 날짜 줄 외에 행 전체를 흐리게 하는 등 보관 상태를 더 분명히 할지
- [ ] 반 상세: 보관된 반의 "변경 기록" 버튼만 남은 머리, 모바일 버튼 두 개 문제(세션 05 후보)와 함께 정리
- [ ] 전체 페이지 캡처에서 사이드바(`sticky h-dvh`)가 중간에 그려짐. 실제 화면 문제는 아니지만 확인용 캡처 방법을 정할지
- [ ] 이전 세션(03, 05)의 후보 그대로

## 남은 일 / 다음 세션에서 할 일
- [ ] 강사 계정 관리(C3): 계정 만들기·정지, 감사 기록(`classId` 없는 기록의 "반" 열·필터 정하기)
- [ ] 학생 기능을 만들 때: 보관된 반은 QR 입장·제출 거부, 수업 회차 자동 열기 제외. 수업 중에 보관하면 열린 회차를 닫고 자동 퇴실 처리(v1은 닫히지 않는 문제가 있었음). QR 토큰은 보관해도 그대로(해제하면 같은 QR)인지 재발급(C5)할지 정하기
- [ ] DB 테스트 기반(테스트 DB 마이그레이션). `updateClass`·`setClassArchived`·`assignTeacher` 자동 테스트
- [ ] 브라우저 확인(세션 03에서 넘어옴): 담당 강사 화면, 강사 읽기 전용, 해제 후 404. 강사 계정으로 보관된 반 보기도 함께
- [ ] v1 이전 계획: v1 `isActive=false` → v2 `archivedAt`(v1에 보관 시각이 없으니 `updatedAt` 등으로 채울지), `teacherId`, `SettingChangeLog`
- 이전 세션에서 넘어온 일(2026-12-05-05 목록 그대로)
