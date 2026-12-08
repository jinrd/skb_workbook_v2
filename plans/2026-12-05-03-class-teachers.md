# 2026-12-05 세션 03: 담당 강사 지정 (C4)

## 목표
관리자가 반 상세 화면에서 담당 강사를 추가·해제하고, 강사는 담당 강사 이름을 볼 수 있게 합니다. 이 기능이 있어야 `requireClassAccess`의 강사 권한을 실제 데이터로 확인할 수 있습니다.

## v1과 다른 점 (v1-reference 확인)
v1에는 지정 기능이 없었습니다. `classes.teacherId`(필수) 하나로 강사 한 명만 연결했고, 반을 만든 사람이 자동으로 담당이 됐으며, 바꾸는 화면과 API가 없었습니다(`prisma/schema.prisma:73`, `src/app/api/teacher/classes/route.ts:74-76`). v2는 이미 만든 `class_teachers`(한 반에 강사 여러 명)를 그대로 씁니다.

## 구현한 것
- 반 상세 `/teacher/dashboard/classes/[classId]`의 설정 카드 위에 "담당 강사" 카드를 추가했습니다. 기존 `FormCard`와 행 모양을 씁니다.
  - 강사: 이름 목록만 봅니다. 아이디는 보여 주지 않습니다.
  - 관리자: 행마다 [해제] 버튼, 카드 아래에 "강사 추가" 선택 칸과 [추가] 버튼이 있습니다. 추가할 강사가 없으면 선택 칸 대신 안내 문구를 보여 줍니다.
  - 빈 상태: "아직 담당 강사가 없습니다."(관리자에게는 " 아래에서 강사를 추가하세요."를 덧붙임)
  - 저장 중: 버튼을 비활성화하고 문구를 "추가 중…", "해제 중…"으로 바꿉니다. 오류는 선택 칸 아래에 표시합니다.
- 지정 대상은 역할이 `user`(강사)이고 정지되지 않은 계정입니다. 조건은 `INSERT … SELECT` 한 문장 안에서 확인하므로, 화면 목록을 거치지 않은 직접 호출도 걸러집니다. 관리자는 모든 반에 접근할 수 있어 지정 대상에서 뺐습니다.
- 해제는 다시 추가하면 되돌릴 수 있으므로 확인창 없이 바로 처리합니다.
- 액션이 끝나면 `refresh()`로 지금 화면을 다시 그립니다. 추가 폼은 담당 목록으로 만든 `key`를 받아, 추가에 성공하면 선택 칸과 오류가 처음 상태로 돌아갑니다. `ResetOnLeave`로 감쌌습니다.
- 감사 로그 테이블이 아직 없어 `logger.info`만 남깁니다(바꾼 사람, 반, 대상 강사의 id).

## 요청 흐름
| 순서 | 파일·함수 | Spring 비유 |
|---|---|---|
| 1 | `[classId]/page.tsx` `ClassDetailContent`: `requireClassAccess` → `Promise.all(getClassDetail, listClassTeachers, 관리자면 listAssignableTeachers)` | `@Controller` GET + `@PreAuthorize` |
| 2 | `[classId]/teachers-card.tsx` `TeachersCard`: 추가 폼(`useActionState`), 행마다 해제 폼(`bind`, `useFormStatus`) | Thymeleaf 폼 조각 |
| 3 | `[classId]/teacher-actions.ts` `assignTeacherAction(classId, prev, formData)`, `removeTeacherAction(classId, teacherId)`: `requireAdmin` → 반 존재 확인 → 입력 검사 → lib → `logger.info` → `refresh()` | `@PostMapping` + `@Valid` |
| 4 | `src/lib/class-teachers.ts`: `listClassTeachers`, `listAssignableTeachers`, `assignTeacher`("added"/"already"/"unavailable"), `removeTeacher` | `@Repository` |

## 만들거나 고친 파일 (사용자 요청으로 모두 Claude 작성)
| 파일 | 작성 | 내용 |
|---|---|---|
| src/lib/class-teachers.ts | Claude | 담당 강사 조회·지정·해제 |
| src/app/teacher/dashboard/classes/[classId]/teacher-actions.ts | Claude | 지정·해제 Server Action |
| src/app/teacher/dashboard/classes/[classId]/teachers-card.tsx | Claude | "담당 강사" 카드 |
| src/app/teacher/dashboard/classes/[classId]/page.tsx | Claude | 세 조회를 함께 보내고 카드 배치, 스켈레톤에 카드 하나 추가 |
| plans/2026-12-05-03-class-teachers.md | Claude | 이 기록 |

마이그레이션, Zod 공용 스키마(`class-schemas.ts`), 권한 함수(`authz.ts`)는 바꾸지 않았습니다.

## 결정한 것
| 항목 | 결정 | 이유 |
|---|---|---|
| 기능 고르기 | 반 보관·감사 로그보다 담당 강사 지정을 먼저 | 사용자 결정 |
| 위치 | 반 상세의 카드(별도 화면이나 반 수정 폼이 아님) | 사용자 결정(Claude 추천). 화면을 옮기지 않고 바로 추가·해제 |
| 강사에게 보이기 | 이름만, 읽기 전용 | 사용자 결정(Claude 추천) |
| 지정 대상 | 강사 역할, 정지 제외. 관리자 제외 | 사용자 결정(Claude 추천) |
| 해제 확인 | 확인창 없음 | 다시 추가하면 되돌릴 수 있고, 브라우저 확인창은 쓰지 않는 방향(`ui.md`, 이전 세션 보류 항목) |
| 구현 방식 | Claude가 작성 | 사용자 결정. 출력 스타일 설정은 default |
| 화면 갱신 | `refresh()` (`next/cache`) | Server Action 안에서 지금 화면을 다시 그림. 반 상세는 캐시를 쓰지 않아 `revalidatePath`가 필요 없음 (`04-functions/refresh.md`) |

## 새로 배운 개념
- `INSERT … SELECT … WHERE 조건`: 넣을 수 있는 대상인지 확인하고 넣는 일을 한 문장으로 처리합니다. 확인과 넣기 사이에 상태가 바뀌는 틈이 없습니다. Kysely는 `.columns([...]).expression(eb => eb.selectFrom(...))` 형태로 씁니다.
- `ON CONFLICT DO NOTHING`: 중복으로 넣으면 오류 대신 0행이 됩니다. 0행이면 "이미 담당"인지 "대상이 아님"인지 한 번 더 조회해서 구분합니다.
- `refresh()`: Server Action에서만 부를 수 있고, 클라이언트 라우터가 지금 화면을 서버에서 다시 받아 그립니다 (`node_modules/next/dist/docs/01-app/03-api-reference/04-functions/refresh.md`).
- `useFormStatus`: 폼 안의 자식 컴포넌트에서 그 폼이 제출 중인지 읽습니다. 행마다 폼이 있을 때 버튼별 "해제 중…"에 씁니다.
- `bind`로 넘긴 인수도 직접 호출하면 아무 값이나 올 수 있어, 액션 안에서 문자열인지 확인합니다.

## 확인
- `pnpm typecheck`, `pnpm lint`: 통과 (Claude 실행)
- `pnpm test`: 2개 파일 14개 테스트 통과, 새 테스트 없음 (Claude 실행)
- `pnpm build`: 통과. `[classId]`는 그대로 `◐` (Claude 실행)
- lib 함수 (Claude가 로컬 `skb_v2_dev`에서 임시 tsx 스크립트 실행, 임시 반 1개·계정 3개를 만들고 끝난 뒤 지움): 강사 지정 → added, 다시 → already, 정지 계정·관리자·없는 id → unavailable, 지정 후 후보 목록에서 빠짐, 해제 → true, 다시 해제 → false
- 브라우저(관리자 추가·해제, 강사 읽기 전용, 강사 계정으로 담당 반이 목록에 보이는지, 모바일 390px): **확인 안 함**
- 강사 세션으로 `assignTeacherAction` 직접 호출 거부: 확인 안 함(코드상 `requireAdmin`이 404)
- `frontend-design` 스킬: 새 화면이 아니라 기존 `FormCard`·행 모양을 다시 쓴 카드라서 부르지 않음

## UI 개선 후보 (`/ui-polish`가 이어받음)
- [ ] 반 목록(표·카드)에 담당 강사 이름 열. 원장이 PC에서 반별 담당을 한눈에 비교할 수 있게
- [ ] 담당 강사 행의 [해제] 버튼이 보조 버튼이라 눈에 잘 띔. 텍스트 버튼이나 아이콘 버튼(44px 유지)으로 낮출지
- [ ] 추가 성공 알림이 없음(목록에 이름이 생기는 것으로만 알 수 있음). 화면 읽기 프로그램용 `role="status"` 안내를 검토
- [ ] 카드 순서: 담당 강사 → 제출 시간 → 사진. "마지막 수정" 줄은 반 정보·설정 기준인데 담당 강사 카드와 같은 묶음에 보임

## 남은 일 / 다음 세션에서 할 일
- [ ] 브라우저 확인: 관리자로 추가·해제·빈 상태·후보 없음, 강사 계정으로 상세(읽기 전용)와 반 목록(담당 반만), 담당 해제 후 그 강사의 상세 접근이 404인지, 모바일 390px
- [ ] 감사 로그(`audit_logs`): 반 생성·수정과 담당 강사 지정·해제를 기록 대상에 넣기
- [ ] v1 이전 계획에 반영: v1 `classes.teacherId` → `class_teachers` 한 행(값이 관리자 계정이면 건너뜀)
- [ ] 강사 계정 관리(C3): 화면에서 강사 만들기·정지. 정지된 강사가 이미 담당인 경우 목록 표시(지금은 정지 여부를 보여 주지 않음)
- [ ] 반 보관(`archivedAt`, 관리자만)
- [ ] `lib/class-teachers.ts`는 DB 테스트 후보(테스트 DB 마이그레이션 방법을 먼저 정해야 함)
- 이전 세션에서 넘어온 일(2026-12-05-02 목록 그대로): Zod 오류 문구 라벨, 저장 성공 알림, 저장하지 않은 변경 경고(사용자 결정 필요), 사이드바 담당 반 목록, iPhone 하단 여백, `.playwright-mcp/` git 제외, `new/actions.ts`의 `readFields` 정리, QR 토큰 재발급(C5), Server Action 직접 호출 거부 확인, `date` 파서와 KST 경계 테스트, 수업 자동 열기·닫기 방식, 로그인 시도 제한 429 확인, 비밀번호 변경·계정 정지, v1 강사 `loginId` 확인, ESLint `consistent-type-imports`
