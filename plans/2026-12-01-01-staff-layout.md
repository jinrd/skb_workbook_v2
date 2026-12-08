# 2026-12-01 세션 01: 첫 화면 링크와 강사 화면 공통 레이아웃

## 목표
지난 세션(로그인)의 마무리 항목을 끝내고, 강사 화면이 함께 쓸 틀(PC 사이드바, 모바일 헤더와 하단 탭)을 만듭니다.

## 구현한 것
- 첫 화면 `/`: 서비스 이름, 학생 안내 문구, "강사 / 관리자 로그인" 버튼
- 강사 홈 주소를 v1과 같은 `/teacher/dashboard`로 옮김. `/teacher`로 들어오면 307로 `/teacher/dashboard`에 보냄
- 로그인 성공 후와 이미 로그인한 상태의 이동 주소를 `/teacher/dashboard`로 변경
- `typedRoutes`를 켬. 없는 주소를 `<Link href>`, `router.push/replace`에 쓰면 타입 오류
- 메뉴 목록 한 곳(`nav-items.ts`): 관리자 전용 표시(`adminOnly`), 현재 메뉴 판단(`exact`/하위 주소)
- 강사 화면 레이아웃: PC(`md` 이상)는 왼쪽 사이드바(메뉴, 이름·역할·로그아웃), 모바일은 상단 헤더(이름·로그아웃)와 하단 탭. 둘 다 HTML에 있고 CSS로 하나만 보임
- 홈 화면 `/teacher/dashboard`: 제목 "오늘 수업"과 빈 상태 안내. 화면에서 `requireStaff()`를 따로 호출

## 만들거나 고친 파일
| 파일 | 작성 | 내용 |
|---|---|---|
| src/app/teacher/login/login-form.tsx | 사용자 | `reset()` 이유 주석, 이동 주소 `/teacher/dashboard` |
| src/app/teacher/dashboard/sign-out-button.tsx | 사용자 | `setPending(false)` 이유 주석. `teacher/`에서 `mv`로 옮김 |
| src/app/page.tsx | 사용자 | 첫 화면, 강사 로그인 링크 |
| src/app/teacher/dashboard/page.tsx | 사용자 | `teacher/page.tsx`를 `mv`로 옮긴 뒤 전체 교체. `<main>` 대신 `<div>` |
| src/app/teacher/login/page.tsx | 사용자 (주석 띄어쓰기 1곳은 Claude, 사용자 요청) | `RedirectIfSignedIn`의 이동 주소 |
| next.config.ts | 사용자 | `typedRoutes: true`, `redirects()`(`/teacher` → `/teacher/dashboard`, `permanent: false`) |
| src/app/teacher/dashboard/nav-items.ts | 사용자 | `NavItem`(`href: Route`), `navItems`, `visibleNavItems`, `isActiveNavItem` |
| src/app/teacher/dashboard/staff-nav.tsx | 사용자 | 클라이언트 컴포넌트 `SidebarNav`, `BottomTabs`(`usePathname`, `aria-current`) |
| src/app/teacher/dashboard/layout.tsx | 사용자 | 사이드바·모바일 헤더·본문·하단 탭 배치. 세션 읽는 부분 3곳을 각각 Suspense로 |
| .claude/rules/ui.md | Claude | v1 디자인을 따르지 않음, PC·모바일 각각 최적화, 색은 `globals.css` 변수로만 |
| plans/2026-12-01-01-staff-layout.md | Claude | 이 기록 |

## 결정한 것
| 항목 | 결정 | 이유 |
|---|---|---|
| 화면 디자인 | v1 디자인을 따르지 않음. v1에서는 기능과 주소만 참고 | 사용자 판단(v1 디자인이 별로). `ui.md`에 반영 |
| PC·모바일 | 각각 맞춘 화면. 강사 화면은 PC 사이드바, 모바일 상단 헤더 + 하단 탭 | 사용자 결정. User-Agent 판별 대신 Tailwind `md:`로 나눔(정적 셸 유지) |
| 강사 화면 주소 | `/teacher/dashboard/*` (v1과 같음) | v1에는 `/teacher` 화면이 없고, 강사 즐겨찾기는 `/teacher/dashboard` |
| `/teacher` 처리 | `next.config.ts` `redirects`, 307 | 조건 없는 주소 이동은 설정에 모음. 308은 브라우저가 오래 기억해 되돌리기 어려움 |
| 탭 항목 | 실제로 만든 화면만 넣음 | 누르면 404가 나는 탭을 만들지 않음 |
| `typedRoutes` | 켬 | 메뉴 주소가 늘어날 예정. 이어 붙인 문자열 주소는 `as Route` 필요 |
| 권한 확인 위치 | 레이아웃의 `requireStaff()`는 표시용, 접근 차단은 각 `page.tsx` | 레이아웃은 화면 이동 때 다시 그려지지 않음 |
| 색 분위기 | 지금 `globals.css` 변수 유지, 화면을 보며 다시 정하기로 미룸 | 변수만 바꾸면 전체가 바뀜 |

## 흐름 정리 (다시 볼 때)

**`/teacher` 입력**: `next.config.ts` `redirects()` → 307 `location: /teacher/dashboard` (화면 파일·React 실행 없음)

**`GET /teacher/dashboard` (로그인함)**
1. 정적 셸: 루트 `layout.tsx` → `dashboard/layout.tsx`의 틀(서비스 이름, 빈 사이드바·헤더·탭 자리) + `page.tsx`의 제목 "오늘 수업"
2. Suspense 4곳이 요청 시 채워짐: `SidebarContent`, `MobileAccount`, `MobileTabs`(레이아웃), `TodayClasses`(화면). 모두 `requireStaff()` → `getStaffSession()`(React `cache`, 요청당 1회 조회)
3. `visibleNavItems(role)`로 거른 메뉴를 `SidebarNav`/`BottomTabs`(클라이언트)에 props로 넘김 → 브라우저에서 `usePathname()`으로 현재 메뉴 강조

**로그인하지 않음**: 정적 셸은 나가지만 Suspense 안의 `requireStaff()`가 `/teacher/login`으로 이동시킴. 이름·역할은 나가지 않음

## 새로 배운 개념
- `next/link`: 바뀐 부분만 받아 오고 보이는 링크는 미리 받음(prefetch) (`01-app/03-api-reference/02-components/link.md`)
- App Router에서 폴더 이동 = 주소 변경. 특수 이름이 아닌 파일(`nav-items.ts` 등)은 `app/` 안에 있어도 주소가 되지 않음
- 오류가 여러 개면 맨 위부터. `.next/` 안의 오류는 생성 파일 문제일 가능성이 큼
- `.next/types`(`next typegen`)와 `.next/dev/types`(`pnpm dev`)는 따로 생성됨. 화면 파일을 옮기면 `.next/dev/types`가 옛 상태로 남아 `typecheck`가 실패할 수 있음 → 지우거나 `pnpm dev`로 갱신
- 주소 이동 방법: `next.config.ts` `redirects`(렌더링 전, 주소만 봄) vs `redirect()`(렌더링 중, 조건 가능). 결과는 같은 307 (`01-app/02-guides/redirecting.md`)
- `typedRoutes`와 `Route` 타입: 실제 주소만 받는 문자열 유니온 (`01-app/03-api-reference/05-config/02-typescript.md`)
- `import type`: 타입만 가져와 컴파일 뒤 사라짐. 클라이언트 번들에 서버 코드가 딸려 가지 않게 함
- 레이아웃은 화면 이동 때 다시 그려지지 않아 현재 주소를 받지 못함 → 현재 탭 강조는 클라이언트 컴포넌트 `usePathname()` (`layout.md` 240줄). 같은 이유로 레이아웃에서의 권한 확인은 믿지 않음 (`authentication.md` 1358줄)
- 메뉴 숨김은 편의, 접근 차단은 서버(`requireAdmin()`). Spring의 `sec:authorize`와 `@PreAuthorize` 관계
- 학생 메뉴는 `navItems`에 없음. 학생은 다른 폴더·다른 인증·다른 레이아웃. Better Auth 역할 `"user"`는 강사
- Tailwind mobile-first: 접두사 없는 클래스가 모바일, `md:`는 768px 이상. 동적으로 이어 붙인 클래스 이름은 생성되지 않음
- `<main>`은 한 화면에 하나 → 레이아웃이 가지면 화면은 `<div>`

## 확인
- `pnpm typecheck`, `pnpm lint`: 단계마다 통과 (Claude 실행, 2단계 직후 한 번은 `.next/dev/types` 때문에 실패 → 사용자가 폴더 삭제 후 통과)
- `pnpm test`: 통과, 2개 파일 14개 테스트 (Claude 실행)
- `pnpm build`: 통과. `/` `○`, `/teacher/dashboard`·`/teacher/login` `◐`, `/teacher`는 목록에 없음 (Claude 실행)
- standalone 서버를 잠깐 띄워 `curl` (Claude 실행)
  - `/teacher` → `307`, `location: /teacher/dashboard`
  - 쿠키 없이 `/teacher/dashboard` → 응답에 `/teacher/login` 이동 지시, 이름·"원장" 없음
- 브라우저 확인(PC·모바일 폭 배치, 현재 탭 강조, 로그아웃 → 재로그인, `/` 버튼 이동): 사용자가 확인을 마쳤다고 알려 줌. 문제 보고 없음
- `typedRoutes` 오타 실험: 확인 안 함(선택 실험)

## 남은 일 / 다음 세션에서 할 일
- [ ] 색 분위기 결정(`globals.css` 변수, 지금은 흰색·슬레이트·파란색)
- [ ] 아이콘 라이브러리 결정(하단 탭 아이콘). 후보 예: `lucide-react` 또는 인라인 SVG
- [ ] 모바일 하단 탭의 iPhone 홈 표시줄 여백(`viewport-fit=cover` + `env(safe-area-inset-bottom)`)은 넣지 않음. 실제 기기에서 확인 후 결정
- [ ] 반 관리 세션: `requireClassAccess(classId)`(강사는 담당 반만), 메뉴에 "반 관리" 추가
- [ ] 첫 `date` 컬럼 세션에서 `pg` date 파서와 KST 경계 테스트 (이전 세션에서 넘어옴)
- [ ] 업무 테이블 이름 규칙 확정, 수업 자동 열기·닫기 방식 결정 (이전 세션에서 넘어옴)
- [ ] 운영 빌드에서 로그인 시도 제한 429와 문구 확인, 프록시 뒤 클라이언트 IP(`advanced.ipAddress`) (이전 세션에서 넘어옴)
- [ ] 비밀번호 변경·계정 정지 방법 (이전 세션에서 넘어옴)
- [ ] v1 강사 `loginId`가 username 규칙에 맞는지 확인 후 이전 (이전 세션에서 넘어옴)
