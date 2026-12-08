# 기술 스택 결정

2026-11-29에 사용자와 합의한 내용입니다. 버전은 결정 시점의 최신 안정판입니다. 여기 없는 항목을 정하거나 결정된 항목을 바꿀 때는 후보와 장단점을 제시하고 사용자 결정을 받습니다.

## 결정된 스택

| 영역 | 선택 | 비고 |
|---|---|---|
| 언어 | TypeScript | 서버와 화면 모두 TypeScript 하나로 갑니다. Spring Boot는 검토 후 제외했습니다. |
| 프레임워크 | Next.js 16.4 (App Router, React 19, `output: 'standalone'`) | Server Action과 Route Handler는 외부에서 직접 호출할 수 있으므로, 모든 Server Action·Route Handler는 공통 권한 확인 함수를 먼저 거칩니다. `proxy.ts`의 확인만으로 끝내지 않습니다. 화면과 PDF·Excel의 필터는 같은 Zod 스키마로 검증합니다. |
| DB | PostgreSQL | v1 운영 DB와 호환을 유지합니다. |
| DB 접근 | Kysely 0.29 (쿼리 빌더) | Drizzle과 Prisma는 쓰지 않습니다. 타입은 `kysely-codegen`으로 DB에서 생성하고, 마이그레이션은 `kysely-ctl`로 SQL을 직접 작성합니다. |
| 강사·관리자 인증 | Better Auth 1.7 | `username`과 `admin`(역할) 플러그인을 씁니다. 비밀번호 해시는 argon2(`@node-rs/argon2`, 2026-11-30 결정)로 지정해 v1 해시와 호환합니다. Kysely와 같은 `pg` Pool을 공유합니다. 로그인은 HTTP(`/api/auth/*`)로 보내 Better Auth 시도 제한을 거칩니다(`auth().api.*` 직접 호출에는 적용 안 됨). |
| 학생·보호자 인증 | 직접 구현 | 학생은 이름과 PIN, 보호자는 링크 토큰을 씁니다. 둘 다 해시만 저장합니다. |
| 첨부 저장소 | NAS (운영 PC에 SMB로 마운트) | 마운트 경로를 컨테이너에 바인드하고 `ATTACHMENT_DIR` 같은 환경 변수로 받습니다. 웹에 공개하지 않고 권한을 확인한 경로로만 내려줍니다. 앱 시작 시 마운트 상태를 확인하고, 임시 파일에 쓴 뒤 rename으로 저장합니다. |
| Excel | exceljs 4.4 | 2026-12-06 결정. 명세(`plans/export-spec.md`)의 자동 필터·머리 고정·시간 서식·글자색을 모두 지원하고, 연간 백업 때 만든 파일을 다시 읽어 확인할 수 있습니다. 2024년 12월 이후 새 릴리스가 없어 보안 공지를 지켜봅니다. 서버에서만 씁니다. Date는 UTC로 적으므로 KST 벽시계 값으로 옮겨 넣습니다(`src/lib/excel/submission-workbook.ts`). |
| 사진 줄이기 | 휴대폰(브라우저 canvas)에서 긴 변 2048px JPEG(품질 0.85) | 2026-12-06 결정. 캔버스에 다시 그려 위치정보(EXIF)가 빠지고 아이폰 HEIC도 JPEG로 바뀝니다. 목록용 썸네일(긴 변 400px)도 휴대폰에서 함께 만들어 올립니다(2026-12-06 결정). 서버는 JPEG 바이트(SOF)와 썸네일 크기(긴 변 512px, 512KB 이하)만 확인하고 다시 인코딩하지 않으므로 sharp는 쓰지 않습니다(v1 사진 이전 때 썸네일이 필요하면 다시 검토). 첨부 fs 호출에는 `/*turbopackIgnore: true*/`를 붙입니다(없으면 standalone 출력에 프로젝트 전체가 들어감). Server Action 본문 한도는 `next.config.ts`에서 64MB. |
| 스타일 | Tailwind CSS 4 | 화면 체계는 `ui.md`, 디자인 기준은 `.claude/design/design-guide.md`. |
| 아이콘 | lucide-react | 2026-12-05 결정. 한 세트만 씁니다. |
| 글꼴 | Pretendard (npm `pretendard`, 동적 부분집합 CSS를 루트 layout에서 import해 자체 호스팅) | 2026-12-05 결정. 외부 CDN을 쓰지 않습니다. |
| 검증 | Zod 4 | |
| PDF | pdfkit 0.21 | 2026-12-08 결정. 월간 실기 기록 PDF(`src/lib/pdf/`). 좌표를 직접 정해 그려 "기록이 안 들어가면 통째로 다음 쪽" 규칙을 그대로 옮기고(`paginate.ts`), 쪽 번호는 `bufferPages`로 나중에 넣습니다. 글꼴은 Pretendard OTF(`src/assets/fonts`, OFL-1.1)를 부분집합으로 넣습니다. 자기 폴더의 글꼴 데이터를 fs로 읽어서 `serverExternalPackages`에 넣었습니다. 사진은 썸네일(긴 변 400px)을 넣습니다(사용자 결정, 인쇄 선명도보다 파일 크기). @react-pdf/renderer는 무겁고 세밀한 쪽 나눔이 어려워 제외했습니다. |
| 예약 작업 | pg-boss 12.41 | 2026-12-08 결정. 앱 안에서 Postgres 기반 예약 작업을 돌립니다(`src/lib/jobs.ts`, `instrumentation.ts`의 `register`에서 시작, 빌드 중에는 안 돎). 같은 DB의 `pgboss` schema에 자기 테이블을 만들므로 운영 DB 사용자에게 schema 생성 권한이 필요하고, `db:codegen`은 이 schema를 뺍니다. 예약은 KST(`tz: "Asia/Seoul"`), 꺼져 있던 동안 놓친 실행은 켜질 때 한 번(`missed: "once"`). 매일 밤 10시 자동 퇴실, 연간 정리 배치도 여기에 더합니다. 시스템 cron + API 방식은 운영 PC 설정과 토큰 관리가 늘어 제외했습니다. |
| 차트 | 직접 그린 SVG(서버 컴포넌트) | 2026-12-08 결정. 필요한 차트가 과제별 완성 시간 꺾은선 하나라 라이브러리(recharts, Chart.js, uPlot, visx, ECharts, Nivo)를 넣지 않았습니다. 좌표는 순수 함수(`src/lib/duration-trend.ts`)가 0~100(%)으로 계산하고, 선은 SVG(`preserveAspectRatio="none"`, `vector-effect: non-scaling-stroke`), 점과 글자는 HTML을 %로 놓아 폭이 바뀌어도 찌그러지지 않게 합니다. 가로축은 연습 순서입니다(날짜 축은 같은 날 점이 겹쳐 모바일에서 촘촘했음). 브라우저 JS가 없고 색은 CSS 변수입니다. 마우스를 올리면 `title`로 값만 보입니다. 툴팁·확대가 꼭 필요해지면 recharts를 다시 검토합니다. |
| QR 코드 | qrcode 1.5 (서버에서 SVG 생성) | 2026-12-06 결정. 반 입장 QR. 클라이언트 번들에 넣지 않습니다. |
| 관리 스크립트 실행 | tsx (dev) | `tsx --env-file=.env.local --conditions=react-server scripts/...`. 2026-11-30 결정 |
| 테스트 | Vitest(단위, KST 경계), Playwright(E2E) | DB 테스트는 로컬 테스트 DB에서만 실행합니다. |
| 배포 | 운영 PC의 Docker | |
| 로그·에러 추적 | pino 10 (JSON, stdout) + Dozzle (실시간 웹 로그 뷰어) | 아래 "운영 로그와 에러 추적" 참고 |

## 운영 로그와 에러 추적 (필수 요구사항)

운영 서버에서 에러나 문제가 생기면, 어느 파일 몇 번째 줄에서 어떤 요청·사용자·화면으로 발생했는지 실시간으로 볼 수 있어야 합니다.

- **로깅 (pino 10):** JSON 한 줄 로그를 stdout에 씁니다. 에러 로그에는 스택(원본 파일:줄), 요청 ID, 사용자 ID, 역할, URL을 남기고, 모든 로그에 KST 시각 필드를 넣습니다.
- **마스킹:** `redact`로 PIN, 비밀번호, 보호자 토큰, 쿠키, Authorization 헤더를 가립니다. 학생 개인정보는 로그에 남기지 않습니다.
- **서버 에러:** `instrumentation.ts`의 `onRequestError`로 렌더링, Server Action, Route Handler 에러를 모두 기록합니다.
- **브라우저 에러:** `error.tsx`/`global-error.tsx` 경계에서 오류 수집 API로 보내 서버 로그에 남깁니다.
- **소스맵:** Next.js 운영 빌드는 서버 코드를 압축합니다. 원본 파일:줄이 나오도록 다음 세 가지를 지킵니다. 2026-11-29에 standalone 실행과 Docker 이미지로 확인했습니다.
  - `next.config.ts`의 `experimental.serverSourceMaps: true`
  - standalone 출력에는 `.map`이 복사되지 않아서, `pnpm build`가 `scripts/build/copy-server-sourcemaps.sh`로 복사합니다.
  - Next.js는 `error.stack`을 소스맵 없이 두고 `util.inspect`에서만 원본 위치로 바꿉니다. 그래서 `src/lib/logger.ts`의 에러 직렬화는 `inspect` 결과를 스택으로 씁니다. 이 셋 중 하나라도 빠지면 스택이 `.next/server/chunks/...js`로 나옵니다.
  - `next build --debug-prerender` 빌드는 운영에 배포하지 않습니다.
- **실시간 보기 (Dozzle):** 운영 PC의 Dozzle 컨테이너로 Docker 로그를 브라우저에서 실시간으로 보고, error 레벨로 걸러 봅니다. simple 인증(`users.yml`)을 켜고, Docker 소켓은 읽기 전용으로 연결합니다. 인터넷에 직접 공개하지 않습니다.
- **디스크:** Docker 로그 드라이버에 `max-size`와 `max-file`을 설정합니다.
- **예비 수단:** SSH 접속 후 `docker logs -f`.
- **외부 전송 금지:** Sentry 클라우드 같은 외부 에러 추적 서비스는 학생 데이터가 외부로 나갈 수 있어 쓰지 않습니다. 에러 묶음 보기나 알림이 더 필요해지면 직접 운영하는 GlitchTip을 검토합니다.

## 아직 정하지 않은 것

- 서버 이미지 처리(sharp, 썸네일이 필요할 때)
- v1 첨부를 Google Drive에서 NAS로 옮기는 방법

## 참고

- v1 코드(`/Users/jinwon/Workspace/02_Active/skb_workbook`)는 동작과 규칙을 확인하는 참고 자료로만 씁니다. v1 스택은 Next.js, Prisma, Google Drive입니다. v2도 Next.js를 쓰지만, v1 코드를 그대로 옮기지 않습니다.
