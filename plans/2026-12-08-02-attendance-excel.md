# 2026-12-08 세션 02: 출석 월간 Excel

## 목표
반 출석 탭에서 한 달 치 출석을 `plans/export-spec.md` 2장대로 Excel로 내려받게 합니다.

## 구현한 것
- 출석 탭에 "월간 Excel" 칸: 달 고르기(이번 달부터 24개월, 기본은 보고 있는 기간의 달) + [Excel 내려받기]. 기록 탭과 같은 칸입니다.
- `GET /api/exports/attendance?classId=&month=YYYY-MM`
  - 권한: 관리자와 그 반 담당 강사만(`getStaffSession` + `canAccessClass`, 보관된 반 포함). 로그인 안 함·권한 없음·반 없음은 404, 잘못된 달은 400.
  - 파일 이름은 `출석기록_YYYY-MM_<반>.xlsx`(UTF-8), 영문 대체 이름은 `attendance-YYYY-MM.xlsx`. `no-store`.
  - 로그에는 사용자 id, 반 id, 달, 행 수만 남깁니다.
- 출석은 **수업 시작 시각의 KST 달**로 나눕니다. 출석 탭 화면과 같은 조회(`listClassAttendance`)를 씁니다.
- Excel 내용(명세 그대로)
  - "학생별 요약": 학생, 출석 횟수, 직접 퇴실, 자동 퇴실, 평균 머문 시간. 평균은 퇴실한 출석만으로 내고, 시간 값(`[h]:mm:ss`)으로 넣습니다.
  - "출석 기록": 날짜, 반, 학생, 입실, 퇴실, 머문 시간, 퇴실 방식(직접 / 수업 끝 자동 / 수업 중). 날짜는 수업 시작의 KST 날짜이고, 입실·퇴실은 KST 벽시계 `hh:mm`입니다.
- 퇴실은 화면과 같은 규칙(`effectiveExit`)으로 계산합니다. 밤 10시 작업 전에 받아도 마감이 지난 출석은 "수업 끝 자동"으로 적힙니다.
- 제출 Excel의 공통 서식(제목, 머리, 고정, 필터, KST 날짜, 시간 값)을 `src/lib/excel/common.ts`로 옮겼습니다. 제출 Excel의 결과는 바뀌지 않았습니다(기존 테스트 통과).
- 월간 Excel 칸을 공통 컴포넌트 `MonthExport`로 옮겨 기록·출석 탭이 같이 씁니다. 모양은 바꾸지 않았습니다.

## 만들거나 고친 파일
| 파일 | 작성 | 내용 |
|---|---|---|
| src/lib/excel/common.ts | Claude | Excel 공통 서식(제출 Excel에서 옮김) |
| src/lib/excel/submission-workbook.ts | Claude | common 사용 |
| src/lib/excel/attendance-workbook.ts, .test.ts | Claude | 출석 두 시트, 학생별 요약(순수 함수) |
| src/app/api/exports/attendance/route.ts | Claude | 내려받기 Route Handler |
| src/app/teacher/dashboard/classes/[classId]/month-export.tsx | Claude | 월간 Excel 칸 공통 컴포넌트 |
| src/app/teacher/dashboard/classes/[classId]/attendance/page.tsx | Claude | 월간 Excel 칸 |
| src/app/teacher/dashboard/classes/[classId]/records/page.tsx | Claude | `MonthExport` 사용 |

## 확인
- `pnpm lint`: 통과
- `pnpm typecheck`: 통과
- `pnpm test`: 통과(18개 파일, 109개 테스트). 새로 attendance-workbook 4개:
  - 학생별 횟수·직접·자동·평균(수업 중은 평균에서 뺌)
  - 시트·머리·고정·필터
  - 00:00 수업에 23:55에 입실해도 날짜는 수업 날(12-01), 입실·퇴실은 KST
  - 마감이 지난 미퇴실은 마감 시각 자동, 수업 중은 퇴실 칸을 비움
- `pnpm build`: 통과
- 개발 DB + curl
  - 비로그인 404, 잘못된 달 400, 없는 반 404, 원장 200(파일 이름 헤더 확인)
  - 받은 파일을 다시 읽어 확인: 12-01 00:00 KST에 시작한 수업은 12월 파일에, 11-30 23:30에 시작해 자정을 넘긴 수업은 11월 파일에 들어감. 입실·퇴실·머문 시간·퇴실 방식이 KST로 맞음
- 원장으로 출석·기록 탭 HTML에 각자의 월간 Excel 폼이 있는 것을 확인했습니다. 화면(스크린샷)과 담당 강사·다른 강사로 내려받기는 확인 안 함
- 실제 Excel 프로그램으로 열기: 확인 안 함
- 이전 세션(01) 출석 탭: 담당 강사는 보이고 담당 아닌 강사는 "찾을 수 없음"인 것을 사용자가 확인했습니다

## 개발용 시험 데이터
- zz최퇴실에 달 경계 확인용 출석 2줄을 더했습니다(11-30 23:30 수업 자동 퇴실, 12-01 00:00 수업 직접 퇴실). 지우지 않습니다.

## 결정한 것
- 출석이 어느 달에 들어가는지는 수업 시작 시각의 KST 날짜로 정합니다(입장 허용 때문에 입실이 전날 밤일 수 있어서). 화면과 Excel이 같습니다.
- 명세에 없는 "비고(반에서 뺀 학생)" 열은 넣지 않았습니다. 필요하면 다음에 더합니다.

## 남은 일 / 다음 세션에서 할 일
- [ ] 연간 정리 배치(1월 1일, 2년 전 한 해): `jobs.ts`에 큐를 더함(`0 0 1 1 *`, KST, missed once). 백업 → 다시 읽어 행 수 확인 → 메모·사진 삭제, 회차별 시간은 남김
- [ ] 출석 1년 보관 정리(data-safety.md)를 같은 배치에서 할지 정하기
- [ ] 관리자 "전체 반" Excel(제출·출석)
- [ ] 학생 상세와 월간 실기 기록 PDF(export-spec 3장, PDF 라이브러리 결정)
- [ ] 분석 화면(완성 시간 추이)
- [ ] 출석 탭에 "입실 안 한 등록 학생" 보여 주기(검토)
- [ ] 세션 08에서 넘어온 나머지(저장소 연결 확인, 기록 필터, 사진 zip, PIN 잠금 표시, 한국어 404, 학생 세션 정리, 비밀번호 변경, 테스트 DB 기반, v1 이전 계획)

## UI 개선 후보
- 출석 탭에도 기간 고르기와 월간 Excel 칸이 목록 위에 있어 모바일에서 목록이 아래로 밀립니다. 세션 08 후보와 같은 문제라 두 탭을 함께 정리합니다(PC는 머리 오른쪽 버튼, 모바일은 보조 메뉴).
- 세션 01의 후보(탭 다섯 개 390px, 출석 수업 제목 줄바꿈, "수업 중" 표시, 퇴실 확인)도 남아 있습니다.
