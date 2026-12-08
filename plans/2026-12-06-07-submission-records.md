# 2026-12-06 세션 07: 제출물 확인(반 기록, 사진 보기)

## 목표
관리자·강사가 반의 제출 기록과 사진을 기간별로 보고 내려받게 합니다. 학생도 이번 수업에 낸 본인 사진을 봅니다. 사진은 권한을 확인하는 경로로만 나갑니다.

## 구현한 것
- 반 탭에 **기록**을 더했습니다(기록·학생·과제·설정). 주소는 `/teacher/dashboard/classes/[classId]/records?from=YYYY-MM-DD&to=YYYY-MM-DD`입니다.
  - 기간: 기본은 오늘(KST), 끝 날 포함, 최대 31일입니다. 이전·다음 기간 버튼, 빠른 기간(오늘, 최근 7일, 이번 달), 시작일·끝 날 직접 고르기(GET 폼, 주소에 남음)가 있습니다.
  - 요약: 학생 수, 제출 수, 연습 시간 합계를 보여 줍니다.
  - 학생별 묶음: 학생은 이름순, 제출은 최근 순입니다. 과제, 연습 시간, 제출 시각(여러 날이면 날짜도), 메모, 사진 썸네일이 나옵니다. 반에서 뺀 학생도 "(반에서 뺌)"으로 표시해 보여 줍니다.
  - 사진: 모바일은 가로로 넘기고, PC는 격자로 보여 줍니다. 썸네일을 누르면 원본이 새 탭에 열리고, 오른쪽 위 버튼으로 내려받습니다(파일 이름 `날짜_학생_과제_순번.jpg`).
  - 상태: 빈 기간이면 안내, 기간이 잘못되면 오늘로 돌리고 안내, 보관된 반이면 읽기 전용 안내를 보여 줍니다.
- 사진 경로 `/api/photos/[photoId]`(Route Handler)
  - 관리자·강사는 그 반 권한(`canAccessClass`)이 있어야 하고, 학생은 본인 사진만 받습니다. 권한이 없거나 사진이 없으면 모두 404입니다.
  - `?size=thumb`면 썸네일(없으면 원본), `?download=1`이면 내려받기 이름을 붙입니다.
  - 응답 헤더는 `image/jpeg`, `Cache-Control: private, max-age=3600`, `nosniff`, `CSP sandbox`입니다.
  - DB에는 있는데 파일이 없으면 id·경로만 에러 로그로 남기고 404를 돌려줍니다.
- 썸네일: 제출할 때 휴대폰에서 원본(2048px)과 함께 400px JPEG를 만들어 올립니다. 서버는 썸네일도 JPEG이고 긴 변 512px, 512KB 이하인지 확인합니다. 파일은 `<사진 id>.thumb.jpg`로 같은 폴더에 둡니다.
- 학생 "이번 수업 제출" 목록에 썸네일을 보여 주고, 누르면 원본을 엽니다.
- 빌드 경고 정리: 첨부 fs 호출의 동적 경로 때문에 standalone 출력에 프로젝트 전체가 들어간다는 경고를 `turbopackIgnore`로 없앴습니다.

## 만들거나 고친 파일
| 파일 | 작성 | 내용 |
|---|---|---|
| migrations/1796525392314_submission-photo-thumbs.ts | Claude | `submission_photos.thumbPath`(비워 둘 수 있음, UNIQUE) |
| src/lib/db-types.ts | Claude(codegen) | thumbPath |
| src/lib/record-filters.ts, .test.ts | Claude | 기간 파싱(Zod, KST), 빠른 기간, 날짜 더하기 |
| src/lib/submission-records.ts | Claude | 반 기록 학생별 묶음 조회, 사진 권한 확인용 조회 |
| src/app/api/photos/[photoId]/route.ts | Claude | 권한 확인 사진 경로 |
| src/app/teacher/dashboard/classes/[classId]/records/page.tsx, record-list.tsx | Claude | 반 기록 화면 |
| src/app/teacher/dashboard/classes/[classId]/class-tabs.tsx | Claude | 기록 탭 |
| src/lib/attachment-store.ts | Claude | `readAttachment`, turbopackIgnore |
| src/lib/submissions.ts | Claude | 썸네일 받기·검사·저장, 내 제출에 사진 id |
| src/lib/submission-schemas.ts | Claude | 썸네일 상수 |
| src/app/student/{submit-form.tsx, actions.ts, my-submissions.tsx} | Claude | 썸네일 만들기·보내기, 내 사진 보기 |
| .claude/rules/permissions.md, tech-stack.md | Claude | 사진 경로·반 기록 권한, 썸네일 결정 |
| migrations/1796526923207_submission-completion-seconds.ts | Claude | 연습 시간(분) → 완성 시간(초), 학생·과제·시각 인덱스 |
| src/lib/submission-schemas.ts, .test.ts | Claude | 시·분·초 검증, 초 표시 |
| src/app/student/submit-form.tsx 외 | Claude | 완성 시간 입력(시·분·초), 표시 "완성 25분 40초", 합계 제거 |
| CLAUDE.md, .claude/rules/data-safety.md | Claude | 완성 시간 뜻, 분석 목적, 연간 정리 때 회차별 시간 보존 |

## 새로 배운 개념
- Route Handler의 params는 전역 `RouteContext<'/api/photos/[photoId]'>`로 타입을 붙입니다(`node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md`).
- 런타임에 정해지는 경로로 fs를 부르면 빌드의 파일 추적이 프로젝트 전체를 standalone에 넣습니다. 호출에 `/*turbopackIgnore: true*/`를 붙여 막습니다(빌드 경고 문구).
- Kysely `fn.agg("array_agg", ...).orderBy(...)`로 사진 id를 순서대로 배열로 받습니다.

## 확인
- `pnpm lint`: 통과
- `pnpm typecheck`: 통과
- `pnpm test`: 통과(13개 파일, 87개 테스트. 새로 record-filters 7개: KST 자정 경계, 끝 날 포함, 잘못된 기간, 월·연 넘김)
- `pnpm build`: 통과(경고 없음, standalone에 `.data` 없음)
- 개발 DB + NAS dev 폴더(임시 반·계정·사진, 끝나고 DB와 NAS 파일 모두 삭제)
  - 제출 3건(사진 6장) 저장, 원본을 썸네일 자리에 넣으면 `photo_invalid`
  - 사진 경로(curl): 비로그인 404, 관리자 원본·썸네일(31KB)·내려받기 200, 담당 아닌 강사 404, 잘못된 id·없는 id 404, 학생 본인 200, 다른 학생 사진 404
  - 담당 아닌 강사의 기록 화면: 404 화면만 나가고 학생 이름·사진 주소 없음(HTTP 상태는 200, 이미 알려진 Suspense 문제)
  - 잘못된 기간 안내, 빈 기간 안내 확인
- 브라우저(관리자, 390px·1280px): 썸네일 6장 모두 400×400으로 불러옴, 모바일 가로 넘기기·PC 격자, 기간 표시 확인
- 개발 서버(사용자가 VS Code에서 띄운 것)에서 반 탭의 서버 렌더링이 바꾸기 전 탭(기록 없음)으로 나와 hydration 경고가 났습니다. 같은 코드를 운영 빌드(포트 3200)로 띄우면 서버도 네 탭을 그렸습니다. 사용자가 개발 서버를 다시 켠 뒤 오류 표시가 사라졌습니다(사용자 확인).
- 실제 휴대폰에서 썸네일이 함께 올라가는지, 아이폰 HEIC는 확인 안 함.

## 결정한 것
- 기록은 기간 단위(시작일~끝 날, 최대 31일)로 보고 학생별로 묶습니다(사용자 결정). 기간 스키마는 나중의 Excel·PDF와 같이 씁니다.
- 썸네일은 휴대폰에서 함께 만듭니다(사용자 결정, tech-stack.md 반영). sharp는 쓰지 않습니다.
- 사진 경로는 권한이 없을 때와 사진이 없을 때를 구분하지 않고 404로 답합니다(permissions.md 반영).
- 연습 시간의 뜻을 바로잡음: "연습한 총 시간(분)"이 아니라 **과제 완성 시간(시·분·초, 짧을수록 좋음)**입니다(사용자 확인, v1과 같은 뜻). `submissions.durationMinutes` → `durationSeconds`(1초~12시간) 마이그레이션, 제출 폼을 시·분·초로 바꾸고 빠른 시간 버튼(30분 등)을 뺐습니다. 기록 화면의 "합계"는 완성 시간에 의미가 없어 뺐습니다.
- 분석 차트의 목적: 학생이 같은 과제를 반복하며 완성 시간이 줄어드는지 추이를 봅니다(사용자 설명). 그래서 연간 정리 때 메모·사진은 지우고 회차별 시간(일시, 반, 학생, 과제, 완성 시간)은 남깁니다(사용자 결정).
- 보관 정책 변경: 제출과 사진은 매달 지우지 않습니다. 매년 1월 1일 배치가 2년 전 한 해 치를 Excel로 백업한 뒤 기록과 파일을 함께 지웁니다. 강사·원장용 삭제 화면은 없습니다(사용자 결정, CLAUDE.md·data-safety.md·permissions.md 반영).
- 사진 캐시는 `private, max-age=3600`입니다. 권한이 바뀌어도 그 브라우저에는 최대 1시간 남을 수 있습니다.

## 남은 일 / 다음 세션에서 할 일
- [ ] 실제 휴대폰 확인은 배포 뒤로 미룹니다(로컬에서는 휴대폰 접속 테스트가 안 됨, 사용자 확인). 그때 제출(아이폰 HEIC 포함) → 기록 화면 썸네일·원본·내려받기를 함께 봅니다.
- [ ] 저장소 연결 확인(표시 파일)과 저장 실패 시 학생 안내
- [ ] 기록 화면 필터 더하기(학생, 과제), 하루치·기간 사진 묶음 내려받기(zip)
- [ ] 월간 Excel 내보내기, 출석 Excel, 월간 실기 기록 PDF: 값과 배치는 `plans/export-spec.md`(2026-12-06 사용자 확인)
- [ ] NAS 휴지통: 앱이 지운 사진이 미니PC 공유의 "Network Trashes Folder"(NAS 휴지통)로 옮겨져 남습니다(확인함, 시험 사진 29장). 학생 본인 삭제·연간 정리가 실제 삭제가 되려면 사진 공유의 휴지통을 끄거나 주기적으로 비워야 합니다(사용자 설정).
- [ ] 연간 정리 배치(2026-12-06 사용자 결정): 매년 1월 1일 KST에 2년 전 한 해(예: 2025-01-01 → 2023년 전체) 제출 기록과 사진을 삭제. 지우기 전 그 해 기록을 Excel 백업으로 만들고 확인된 뒤에만 삭제, 결과는 감사 로그. 화면 삭제 기능은 만들지 않음. 만들 때 정하기: 실행 방식(스케줄러 또는 관리 스크립트), 백업 파일 저장 위치(NAS 백업 폴더 제안), 백업에 넣을 열. 사진은 보관하지 않고 함께 삭제(Excel에는 사진 장수만, 사용자 결정)
- [ ] 학생 상세와 월간 실기 기록 PDF
- [ ] 퇴실과 자동 퇴실(pg-boss 또는 cron 결정 필요), 강사 출석 화면
- [ ] 강사 화면에서 PIN 잠금 상태 표시, 한국어 404 화면(Suspense 안 notFound가 HTTP 200인 문제 포함)
- [ ] 오래된 `student_sessions` 정리, 본인 비밀번호 변경, 테스트 DB 기반, 코드 정렬 도구, v1 데이터 이전 계획

## UI 개선 후보
- 사진 크게 보기가 새 탭에 원본 JPEG만 띄웁니다. 앞뒤로 넘기는 보기 화면(라이트박스)이 있으면 좋습니다.
- 내려받기 버튼(44px)이 썸네일 오른쪽 위를 가립니다. 모바일 썸네일 128px에서 특히 큽니다.
- 기간 영역(이전·다음, 빠른 기간, 날짜 두 칸 + 보기)이 모바일에서 세로로 길어 첫 화면에 기록이 적게 보입니다. design-guide의 "모바일 필터는 시트 + 칩"을 검토합니다.
- 빠른 기간 버튼의 현재 표시가 테두리 색뿐입니다.
- 학생 묶음 머리의 요약(제출 n건, 합계)이 오른쪽 끝에 붙어 PC에서 이름과 멀리 떨어집니다.
- 반 목록에서 반을 누르면 여는 기본 탭을 "기록"으로 바꿀지 검토합니다.
- 사진 썸네일 마크업이 학생 화면(`my-submissions.tsx`)과 강사 화면(`record-list.tsx`)에 따로 있습니다. 공통 컴포넌트로 합칠 후보입니다.
- 앞 세션의 후보도 남아 있습니다: 학생 화면 탭 나누기, 제출 폼 다듬기, 404 화면, 폼 부품 공통 위치, 반 QR 크게 보기, 아이콘 버튼 공통 클래스.
