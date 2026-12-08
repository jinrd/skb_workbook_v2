# 2026-12-08 세션 16: 관리자 전체 반 월간 Excel + 월간 PDF 완성 시간 추이

## 목표
관리자가 한 달 치 모든 반의 제출·출석을 파일 하나로 받게 하고, 학생 월간 PDF 1쪽에 과제별 완성 시간 추이를 넣는다.

## 구현한 것
- 전체 반 월간 Excel: 반 목록 아래 "전체 반 월간 Excel"(관리자만, 반이 하나라도 있을 때). 폼 하나에 달 선택, 버튼 [제출 기록][출석](`formAction`).
  - `GET /api/exports/submissions?scope=all&month=YYYY-MM` → `제출기록_YYYY-MM_전체.xlsx`(연간 백업과 같은 `listExportRows(null)`)
  - `GET /api/exports/attendance?scope=all&month=YYYY-MM` → `출석기록_YYYY-MM_전체.xlsx`(월간 정리 백업과 같은 `listAllAttendanceForBackup`)
  - 조건은 `monthlyExportQuerySchema`(반 하나 `classId` 또는 `scope=all` 중 정확히 하나), 권한은 `resolveExportScope`(전체는 관리자만, 반 하나는 기존과 같음). 보관된 반 포함.
- 월간 PDF 추이: 과제별 표 아래 "과제별 완성 시간 추이" + 과제마다 작은 꺾은선(한 줄 2칸, 높이 96pt), 세로 눈금 글자, 첫·마지막 날짜, 점은 30개까지(넘으면 선만), 한 번뿐이면 점 하나. PDF와 같은 달·반·과제 기록, `buildTrendCharts` 재사용. 줄이 안 들어가면 다음 쪽(제목은 첫 줄과 함께).

## 만들거나 고친 파일
| 파일 | 작성 | 내용 |
|---|---|---|
| src/lib/export-filters.ts, .test.ts | Claude | `monthlyExportQuerySchema` + 테스트 3개(KST 2027-01 경계 포함) |
| src/lib/export-scope.ts | Claude | `resolveExportScope` |
| src/app/api/exports/submissions/route.ts, attendance/route.ts | Claude | `scope=all` |
| src/lib/attendance.ts | Claude | `listAllAttendanceForBackup` 설명(관리자 전체 Excel도 씀) |
| src/app/teacher/dashboard/classes/all-classes-export.tsx, page.tsx | Claude | 전체 반 칸 |
| src/lib/pdf/student-monthly-pdf.ts, .test.ts | Claude | `trends` 입력, `drawTrend`, 테스트 2개 |
| src/app/api/exports/student-pdf/route.ts | Claude | `buildTrendCharts(submissions)` 전달 |
| plans/export-spec.md, .claude/rules/permissions.md | Claude | 전체 반 파일 이름, PDF 추이, 권한 |

## 확인
- `pnpm lint`, `pnpm typecheck`: 통과. `pnpm test`: 28 files / 182 tests 통과. `pnpm build`: 통과
- 운영 빌드(`next start -p 3100`, 관리자 로그인): 전체 반 제출 Excel 200(`제출기록_2026-12_전체.xlsx`, 요약·학생·과제별·제출 기록 시트, 반 2곳의 행), 전체 반 출석 Excel 200(학생별 요약·출석 기록), `classId`+`scope=all` 함께 400, 기존 반별 출석 200. 반 목록 아래 칸 보임(1280px).
- 실제 학생(zz김민지) 12월 PDF 200: 1쪽에 과제 2개 추이 차트, 이어서 기록 목록(5쪽).
- 비로그인 `scope=all` 404(dev 서버, curl).
- dev 서버(`pnpm dev`, 3000)에서는 새 경로가 500(`monthlyExportQuerySchema`가 undefined). 로그에 05:17 이후 다시 컴파일한 기록이 없어 dev 서버가 바뀐 파일을 다시 읽지 못한 것으로 보임. dev 서버를 다시 켜면 해결될 것으로 예상하나 확인 안 함.
- dev 서버를 다시 켠 뒤(3000) 강사 `zzcheckt`(비밀번호는 사용자가 관리자 화면에서 재설정, 기록 안 함): 전체 반 제출·출석 `scope=all` 404, 담당하지 않는 zz시험반 404, 담당 반(zz월요반) 제출·출석 Excel 200. 새 경로가 정상 응답해 dev 500은 다시 켠 뒤 사라짐.
- 같은 김에 세션 15 남은 확인: 강사 오늘 수업(390px) "담당 반이 없습니다" → `zzcheckt`를 `zz월요반` 담당으로 넣은 뒤(개발 DB, 지우지 않음) "오늘은 수업이 없습니다 / 다음 수업: 12월 14일 (월) 09:00 zz월요반".
- 확인 안 함: 반 목록 칸의 390px 모양, 관리자로 3000에서 다시 받기(3100 운영 빌드에서는 확인), 관리자 "반 없음" 빈 상태(코드로만), 실제 휴대폰.

## 결정한 것
- 전체 반 Excel 위치: 반 목록 아래(새 메뉴 없음, 사용자 결정).
- PDF 추이 기간: 그 달만(PDF 필터와 같음, 사용자 결정). 배치: 과제마다 작은 차트 한 줄 2개(사용자 결정).

## 남은 일 / 다음 세션에서 할 일
- [ ] 오늘 수업에 최근 제출 사진, 카드 안 QR(사용자: 나중에 기회 되면)
- [ ] 관리자 하단 탭 6개 정리(메뉴 구조 결정 필요), 학생 화면 [제출 내역 보기] 스크롤, 글쓰기 스켈레톤 높이
- [ ] `design-guide.md` 5장 정정(업데이트·학생 메뉴, 학생 화면 탭)
- [ ] 배포 뒤 실제 휴대폰 확인, 운영 `BACKUP_DIR` 설정 확인

## UI 개선 후보
- 반 목록 아래 "전체 반 월간 Excel" 칸은 반별 `MonthExport`와 같은 모양의 별도 컴포넌트입니다(버튼 두 개라 공유 못 함). 공통화 검토.
- PDF 추이 차트 색(`#0f766e`)은 `globals.css` 주색과 같은 값을 PDF 파일 안에 따로 적었습니다(PDF는 CSS 변수를 못 씀).
