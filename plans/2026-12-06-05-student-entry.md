# 2026-12-06 세션 05: 학생 입장

## 목표
학생이 반 QR로 들어와 이름과 PIN으로 본인을 확인하고 학생 세션을 받게 합니다. 입장할 때 입실 시각도 기록합니다. 강사 화면에는 반 QR을 보여 줍니다.

## 구현한 것
- 마이그레이션 1개
  - `students`에 `pinFailedCount`, `pinLockedUntil` 컬럼을 더했습니다.
  - `student_sessions`: 토큰은 SHA-256 해시만 저장합니다. 학생, 반, 수업 시작 시각, 만료 시각, 무효화 시각을 둡니다.
  - `attendances`: 반, 학생, 수업 시작·끝, 입실, 퇴실, 퇴실 방식. 학생·수업당 한 줄이고, 반·학생 FK는 RESTRICT입니다.
- **입장 화면** `/join/[token]` (학생 휴대폰, 로그인 없이 열리는 공개 화면, 검색 제외)
  - 반 이름과 오늘 수업 시간, 제출 마감을 보여 줍니다.
  - 수업 시간이 아니면 입력 칸 대신 "다음 수업은 12월 7일 (월) 19:00이고, 18:50부터 입장할 수 있습니다"처럼 안내합니다. 시간표가 없을 때와 보관된 반일 때도 따로 안내합니다.
  - 이미 입장한 기기에서 열면 "이미 입장했습니다 · 내 화면으로 가기"를 보여 줍니다.
  - 실패하면 이름은 남기고 PIN은 비운 뒤, PIN 칸으로 포커스를 옮깁니다. 화면을 떠나면 칸을 모두 비웁니다(`ResetOnLeave`).
- **입장할 때 서버가 확인하는 것** (`src/lib/student-entry.ts`)
  1. 토큰 모양
  2. 반이 있고 보관되지 않았는지
  3. 지금이 수업 시간인지(`findSubmitWindow`)
  4. 이 반에 지금 등록된 같은 이름의 학생이 있는지
  5. PIN 잠금 여부
  6. PIN(argon2)
  - 이름이 없을 때도 PIN 확인만큼 시간을 써서, 응답 시간으로 등록된 이름을 알아낼 수 없게 했습니다.
  - PIN 시도 제한: 학생 행을 잠그고(`FOR UPDATE`) 연속 실패 횟수를 셉니다. 5번째에 10분 잠그고, PIN을 맞히거나 재설정하면 풀립니다.
  - 성공하면 세션 행과 입실 기록을 한 트랜잭션으로 씁니다. 입실은 같은 수업에 처음 입장한 시각만 남깁니다(`ON CONFLICT DO NOTHING`).
- **학생 세션** (`src/lib/student-session.ts`)
  - 쿠키 `skb_student`: 256비트 무작위 토큰. httpOnly, SameSite=Lax이고, 서비스 주소가 https면 secure를 켭니다. 만료는 제출 마감입니다.
  - 요청마다 DB에서 확인합니다: 해시 일치, 무효화 안 됨, 만료 전, 그 반에 지금 등록됨, 반이 보관되지 않음.
- **학생 화면** `/student`
  - 반 이름, "OOO님, 입장했습니다", 입실 시각, 제출 마감, "연습 제출 화면은 준비 중입니다", [이 기기에서 나가기]
  - 나가기는 세션을 무효화하고 쿠키를 지웁니다. 입실 기록은 그대로입니다. 퇴실 기능이 아닙니다.
  - 세션이 없으면 "입장한 수업이 없습니다"를 보여 줍니다.
- **반 QR 카드** (반 "설정" 탭 맨 위)
  - QR SVG(`qrcode`, 서버에서 생성)와 입장 주소, [주소 복사]
  - 관리자는 [QR 새로 만들기]를 그 자리에서 펼쳐 확인한 뒤 토큰을 교체합니다.
  - 변경 기록 `class.join.regenerate`를 남기고, 토큰 값은 남기지 않습니다. 보관된 반은 QR 대신 안내를 보여 줍니다.
- 다음 수업 계산 `findNextWindow`(KST)와 시각 표시 `formatKstTime`, `formatKstDayTime`을 더했습니다.

## 만들거나 고친 파일
| 파일 | 작성 | 내용 |
|---|---|---|
| migrations/1796520337855_student-entry.ts | Claude | 학생 PIN 잠금 컬럼, student_sessions, attendances |
| src/lib/db-types.ts | Claude(codegen) | 새 테이블 타입 |
| src/lib/schedule.ts, schedule.test.ts | Claude | `findNextWindow`와 KST 테스트 5개 |
| src/lib/time.ts, time.test.ts | Claude | `formatKstTime`, `formatKstDayTime`과 테스트 |
| src/lib/student-session.ts | Claude | 학생 세션 토큰·쿠키·조회·종료 |
| src/lib/student-entry.ts | Claude | 입장 정보, 입장(시도 제한, 세션, 입실), 입실 시각 조회 |
| src/lib/students.ts | Claude | PIN 재설정 때 잠금도 풂 |
| src/lib/classes.ts | Claude | `getJoinToken`, `regenerateJoinToken` |
| src/lib/join-qr.ts | Claude | 입장 주소와 QR SVG |
| src/lib/audit-log.ts, audit-logs/audit-log-text.ts, .test.ts | Claude | `class.join.regenerate` |
| src/app/join/[token]/{page.tsx, enter-form.tsx, actions.ts} | Claude | 입장 화면 |
| src/app/student/{page.tsx, actions.ts} | Claude | 학생 화면, 나가기 |
| src/app/teacher/dashboard/classes/[classId]/{join-qr-card.tsx, join-qr-controls.tsx, join-actions.ts, page.tsx} | Claude | 반 QR 카드 |
| package.json, pnpm-lock.yaml | Claude | `qrcode`, `@types/qrcode` 추가 |
| .claude/rules/tech-stack.md, permissions.md | Claude | QR 라이브러리 결정, 입장·QR 권한 |

## 새로 배운 개념
- `cacheComponents`에서 렌더링 중 `new Date()`를 쓰면 개발 모드에서 "unstable value while prerendering" 오류가 납니다. `await connection()`으로 요청 때 렌더링한다고 밝히거나, 비교를 DB `now()`로 합니다. `/student`에서 겪었습니다. (`node_modules/next/dist/docs/.../connection.md`)
- 쿠키는 Server Action이나 Route Handler에서만 쓸 수 있습니다. 입장 action에서 `cookies().set` 뒤에 `redirect`합니다. (`cookies.md`)
- 개발 모드(StrictMode)에서는 `ResetOnLeave`가 처음 붙을 때 한 번 다시 만들어져, 너무 빨리 입력한 값이 지워질 수 있습니다. 운영 빌드에서는 생기지 않습니다. Playwright로 바로 입력하다가 겪었습니다.

## 확인
- `pnpm lint`: 통과
- `pnpm typecheck`: 통과
- `pnpm test`: 통과(10개 파일, 73개 테스트, TZ=America/Los_Angeles)
- `pnpm build`: 통과
- 로컬 dev DB 스크립트(임시 데이터를 만든 뒤 지움)
  - 열린 수업이 있는 반은 window가 있고, 다른 요일만 있는 반은 next를 계산합니다.
  - 잘못된 토큰은 null입니다.
  - 수업 시간이 아닌 반은 `closed`입니다.
  - 다른 반 학생, 없는 이름은 `invalid`입니다.
  - PIN을 4번 틀리면 `invalid`, 5번째는 `locked`(10분)이고, 잠긴 동안에는 맞는 PIN도 `locked`입니다.
  - PIN 재설정으로 잠금이 풀립니다.
  - 입장에 성공해도 토큰 원본은 저장되지 않고(해시 64자), 입실은 1줄입니다.
  - 4번 실패한 뒤 성공하면 횟수가 0이 됩니다.
  - 반에서 뺀 학생은 `invalid`, 보관된 반은 `closed`입니다.
  - 출석이 있는 학생은 DELETE가 23503으로 막힙니다.
- 브라우저(관리자 PC 1280, 학생 모바일 390)
  - QR 카드가 보입니다.
  - PIN이 틀리면 안내가 나오고 이름은 남으며 PIN은 비워집니다.
  - 맞는 PIN으로 입장하면 `/student`(입실 10:30, 제출 마감 12:09)로 갑니다.
  - 입장 화면을 다시 열면 "이미 입장했습니다"가 보입니다.
  - 나가기를 하면 세션이 무효화되고 안내가 사라집니다.
  - 수업 시간이 아닌 반은 다음 수업을 안내합니다.
  - QR을 새로 만들면 토큰이 바뀌고 옛 주소는 404이며, 변경 기록이 남습니다.
  - `/student`의 `new Date()` 개발 오류를 고친 뒤 콘솔 오류는 0건입니다.
- 사용자가 직접 확인함(2026-12-06): 실제 휴대폰으로 QR 찍어 입장, 담당 강사 계정으로 본 QR 카드
- 확인 안 함(사용자도 시험하지 못함)
  - 학생 세션이 수업 마감 시각에 실제로 끝나는지(만료 비교는 코드로만 확인)
  - 같은 학생이 두 기기로 입장하는 경우
- 임시 반·학생·계정은 모두 지웠습니다(남은 0건).

## 결정한 것
- 입장할 때 입실도 기록합니다. 퇴실과 자동 퇴실은 다음 세션에서 합니다(사용자 결정).
- QR은 `qrcode`로 서버에서 SVG로 만듭니다. QR 새로 만들기는 관리자만 합니다(사용자 결정, tech-stack.md·permissions.md).
- PIN을 연속 5번 틀리면 10분 잠급니다. 학생 기준입니다(사용자 결정).
- 여러 기기 동시 입장을 허용하고 이전 기기 세션은 유지합니다(사용자 결정).
- 세션은 그 수업의 제출 마감에 끝납니다(Claude 계획, 사용자 이견 없음).
- 입장 주소는 `BETTER_AUTH_URL`을 기준으로 만듭니다. 운영에서 학생 휴대폰이 접속할 수 있는 주소여야 합니다(Claude 판단).

## 남은 일 / 다음 세션에서 할 일
- [ ] 연습 제출(과제 선택, 연습 시간, 메모, 사진, NAS 저장)
  - `/student`에 붙입니다. 세션의 반·수업으로 제출하고, 보이는 과제만 고를 수 있게 하고, 서버에서 다시 확인합니다.
- [ ] 퇴실과 수업이 끝날 때 자동 퇴실
  - 자동 실행 방식(pg-boss 또는 cron)을 정해야 합니다.
  - 퇴실 뒤 다시 입장했을 때 기록을 어떻게 남길지도 정해야 합니다.
- [ ] 강사 출석 화면(반 탭 "출석"), 출석 Excel
- [ ] 강사 화면에서 학생 PIN 잠금 상태를 표시하기(지금은 PIN 재설정으로만 풂)
- [ ] 한국어 404 화면(`app/not-found.tsx`)
  - Suspense 안에서 `notFound()`를 부르면 HTTP 상태가 200으로 나갑니다. 화면은 404 안내입니다.
- [ ] 오래된 `student_sessions` 행 정리(만료 후 삭제) 정책
- [ ] 본인 비밀번호 변경, 관리자 비밀번호 재설정 스크립트
- [ ] 테스트 DB 마이그레이션과 DB 테스트 기반(입장 로직을 자동 테스트로 옮길 곳)
- [ ] 코드 정렬 도구 도입 여부(사용자 결정 필요)
- [ ] v1 데이터 이전 계획(v1 joinToken "class-…" 형식도 받도록 토큰 검사를 맞춰 둠)

## UI 개선 후보
- 404 화면이 Next.js 기본(영어 "This page could not be found")입니다. 강사 화면도 같습니다.
- 입장·학생 화면은 `panel` 하나에 모든 것을 넣은 단순한 한 열입니다.
  - 학생 화면의 위계(반 이름, 인사, 시각)와 PIN 숫자 패드를 쓸지 검토합니다.
- 입장 폼이 강사 폼 부품(`describedBy`, `ResetOnLeave`)을 `app/teacher/.../class-form-fields`에서 가져옵니다. 공통 위치(`src/components/ui`)로 옮기는 정리가 필요합니다.
- 반 QR 카드: 크게 보기(수업 화면에 띄우기)와 인쇄·PNG 내려받기가 없습니다.
- 학생 화면의 "연습 제출 화면은 준비 중입니다" 문구는 제출 기능을 만들 때 지웁니다.
- 앞 세션의 후보도 남아 있습니다: 아이콘 버튼 공통 클래스, 줄마다 반복되는 버튼의 접근성 이름, 반 목록의 과제·학생 수 열, 기본 탭.
