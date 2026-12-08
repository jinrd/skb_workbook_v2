# 2026-12-05 세션 05: 변경 기록(감사 로그) 관리자 화면

## 목표
세션 04에서 남기기 시작한 감사 로그를 원장이 화면에서 볼 수 있게 합니다. 화면 이름은 "변경 기록"입니다.

## 구현한 것
- `/teacher/dashboard/audit-logs` (관리자만, 강사는 404)
  - 필터: 월(KST, 기본은 이번 달, [‹][›]로 이동, 이번 달 뒤로는 못 감)과 반(모든 반 또는 하나). 주소 `?month=YYYY-MM&classId=…`. 잘못된 값은 이번 달·모든 반으로 되돌립니다. 반 고르기는 `next/form` GET 폼이라 JS 없이도 동작하고, 달 이동 링크는 고른 반을 유지합니다
  - 목록: KST 날짜별 묶음("12월 5일 토요일"), 한 줄은 시각(HH:mm), 내용, 반(상세 링크, 지워진 반은 "삭제된 반"), 바꾼 사람(없으면 "자동 작업")
  - 내용 문구: "반을 만들었습니다", "반 정보를 고쳤습니다" + 바뀐 칸마다 "제출 유예 10분 → 30분"(반 화면과 같은 라벨·단위, 빈 값은 "없음"), "담당 강사를 지정/해제했습니다" + 강사 이름. 모르는 종류나 모양이 다른 `details`는 "알 수 없는 기록"
  - 상태: 스켈레톤, 빈 상태(반을 골랐으면 "모든 반 보기"), 500건을 넘으면 잘렸다는 안내
  - 페이지 머리도 `requireAdmin` 뒤(Suspense 안)에 그려, 강사에게 보내는 HTML에 화면 설명이 남지 않게 했습니다
- 메뉴: "변경 기록"(관리자만). PC 사이드바는 "관리" 제목 아래에 묶고, 모바일은 하단 탭 3번째
- 반 상세(관리자): 머리 오른쪽에 "변경 기록" 버튼 → 그 반으로 걸러진 목록

## 요청 흐름
| 순서 | 파일·함수 | Spring 비유 |
|---|---|---|
| 1 | `audit-logs/page.tsx` `AuditLogsContent`: `requireAdmin` → `await searchParams` → `connection()` → `parseAuditFilter(params, now)` | `@GetMapping` + `@PreAuthorize` + `@Valid @ModelAttribute` |
| 2 | `lib/audit-log.ts` `listAuditLogs(filter)`: `kstMonthRange`, `classes` LEFT JOIN, 최근 순, 501건까지 / `listActiveClasses`(반 선택지) | `@Repository` |
| 3 | `audit-logs/audit-log-text.ts` `describeAuditEntry(action, details)`: Zod로 details 확인 → 문구 | 뷰 헬퍼(`MessageSource`) |
| 4 | `FilterBar`, `AuditLogList`(날짜 묶음) → `AuditLogItem` → `AuditLineItem` | Thymeleaf 뷰 |

## 만들거나 고친 파일 (모두 Claude 작성)
| 파일 | 내용 |
|---|---|
| src/lib/audit-filter.ts | `auditFilterSchema`(화면과 나중의 내보내기가 같이 씀), `parseAuditFilter`, `shiftMonth`, `monthParam` |
| src/lib/audit-filter.test.ts | KST 월 경계(UTC 11/30 15:00 = KST 12월), 잘못된 값, 연도 넘김 |
| src/lib/audit-log.ts | `AuditLogRow`, `AUDIT_LOG_LIMIT`, `listAuditLogs` 추가 |
| src/app/teacher/dashboard/audit-logs/audit-log-text.ts | `describeAuditEntry` |
| src/app/teacher/dashboard/audit-logs/audit-log-text.test.ts | 라벨·단위, 0과 빈 값, 강사, 알 수 없는 기록 |
| src/app/teacher/dashboard/audit-logs/page.tsx | 화면 |
| src/app/teacher/dashboard/nav-items.ts, staff-nav.tsx | "변경 기록" 메뉴, 사이드바 "관리" 묶음, 링크를 `li`로 감쌈 |
| src/app/teacher/dashboard/classes/[classId]/page.tsx | 관리자에게 "변경 기록" 버튼 |
| .claude/design/design-guide.md | 5장 결정 기록 |

## 결정한 것
| 항목 | 결정 | 이유 |
|---|---|---|
| 나누기 | 월 단위, 한 달 500건까지 | 사용자 결정(Claude 추천). 설정 변경은 한 달 수십 건 수준 |
| 메뉴 | PC "관리" 묶음 + 모바일 하단 탭 | 사용자 결정(Claude 추천) |
| 화면 이름 | "변경 기록" | 개발 용어를 쓰지 않음(design-guide 3장 문구) |
| 레이아웃 | 날짜별 묶음, PC·모바일 같은 마크업 | frontend-design 스킬로 설계. 표를 두 벌 그리지 않음 |
| 필터 스키마 | `lib/audit-filter.ts`(server-only 아님) | 화면과 내보내기가 같은 Zod 스키마를 써야 함(`tech-stack.md`) |

## 새로 배운 개념
- `connection()`: 요청이 올 때까지 렌더링을 기다리게 합니다. `cacheComponents`에서 `new Date()`를 쓰기 전에 부릅니다 (`04-functions/connection.md`)
- `next/form`의 `<Form action="/경로">`: GET 폼을 클라이언트 이동으로 처리합니다. 입력값이 주소의 검색 값이 됩니다 (`02-components/form.md`)
- Zod `.catch(값)`: 검사에 실패하면 오류 대신 그 값을 씁니다. 주소 값처럼 사용자가 마음대로 바꿀 수 있는 입력을 기본값으로 되돌릴 때 씁니다
- CSS `display: contents`(`md:contents`): 감싼 요소를 없는 것처럼 만들어, 자식이 바깥 그리드의 칸이 됩니다. 같은 마크업으로 모바일은 한 줄, PC는 두 열로 씁니다
- `notFound()`가 Suspense 안에서 나면 그 경계 밖의 정적 셸은 그대로 보냅니다. 숨겨야 할 내용은 권한 확인 뒤에 둡니다

## 확인
- `pnpm typecheck`, `pnpm lint`, `pnpm build`: 통과 (`audit-logs`는 `◐`) (Claude 실행)
- `pnpm test`: 5개 파일 31개 통과(새 11개) (Claude 실행)
- 브라우저 (Claude, Playwright, 실행 중인 개발 서버). 로컬 `skb_v2_dev`에 임시 관리자·강사 계정을 만들어 확인하고, 끝난 뒤 임시 반·기록·계정을 모두 지웠습니다:
  - 관리자 1280px: 반 만들기 → 수정(설명, 제출 유예) → 변경 기록에 2건이 날짜 묶음으로 나옴, "설명 없음 → 오전반", "제출 유예 10분 → 30분" 확인. 사이드바 "관리" 묶음 확인
  - 반 필터: 다른 반을 고르면 빈 상태 + "모든 반 보기", 달 이동 링크가 고른 반을 유지
  - 390px: 반 상세의 "변경 기록" 버튼 → 그 반으로 걸러진 목록, 가로 넘침 없음, 하단 탭 3개
  - 강사: 404 화면, 메뉴에 "변경 기록" 없음, 받은 HTML에 화면 설명 문구 없음
  - 콘솔 오류 0
- 확인 안 함: 768px, 500건 넘을 때 안내, 지워진 반("삭제된 반") 표시, 키보드 Tab 순서
- **주의**: Playwright 브라우저에 로그인되어 있던 사용자 관리자 세션을 로그아웃했습니다. 다시 로그인해야 합니다

## UI 개선 후보 (`/ui-polish`가 이어받음)
- [ ] 반 상세 모바일: 머리에 버튼 두 개("변경 기록", "반 수정")가 제목 옆에 붙어 좁음. 모바일은 "더보기" 메뉴로 묶을지(design-guide "행동 버튼")
- [ ] 변경 기록 모바일: 내용 아래 줄의 반·바꾼 사람에 구분 표시가 없어 어느 쪽이 사람인지 바로 안 보임
- [ ] 변경 기록 PC: 열 이름 줄과 첫 날짜 머리가 가까워 겹쳐 보임. 열 이름을 첫 패널 안으로 넣을지
- [ ] 탭 제목(metadata)은 정적이라 강사가 404를 받아도 탭에 "변경 기록"이 보임(반 수정 화면도 같음). 필요하면 `generateMetadata`에서 권한 확인
- [ ] 이전 세션(03)의 후보: 반 목록 담당 강사 열, [해제] 버튼 무게, 추가 성공 알림, 카드 순서

## 남은 일 / 다음 세션에서 할 일
- [ ] 반 보관(`archivedAt`, 관리자만). 감사 종류 `class.archive`·`class.unarchive`를 `AuditEntry`·`describeAuditEntry`에 더하기. 보관한 반도 변경 기록 필터에 나오게(`listActiveClasses` 대신 모든 반)
- [ ] 강사 계정 관리(C3). 계정 기록은 `classId`가 없으므로 변경 기록의 "반" 열·필터를 일반화할지 그때 정하기
- [ ] 변경 기록 Excel 내보내기가 필요하면 `auditFilterSchema`를 그대로 쓰기
- [ ] 브라우저 확인(세션 03에서 넘어옴): 담당 강사 추가·해제 화면, 강사 읽기 전용, 해제 후 404
- [ ] DB 테스트(테스트 DB 마이그레이션 방법), v1 이전 계획(`teacherId`, `SettingChangeLog`)
- 이전 세션에서 넘어온 일(2026-12-05-04 목록 그대로)
