# 2026-12-05 세션 02: UI 다듬기 — 반 목록·반 상세·반 만들기·반 수정

## 목표
`/ui-polish 반 관리, 반 수정`. 기능은 그대로 두고 반 화면의 UI/UX를 `design-guide.md` 기준으로 다듬습니다. 세션 중 사용자가 정한 것: 색 분위기, 메뉴 구조, 아이콘, 글꼴, 폼·목록 배치, 디자인 작업에 쓸 스킬.

## 진행 순서 (다시 볼 때)
1. 진단표 13개 → 전부 고침(공통 머리, 스켈레톤, 404, 버튼 클래스, 색·글꼴 등)
2. 사용자 요청: 입력칸이 쓸데없이 큼 → 칸 너비 조정, 모바일 설정 2열
3. 사용자 요청: ui-ux-pro-max 스킬로 폼 구조·UX 디자인 → Claude가 **폼 동작**(오류 포커스 등)만 고침. 사용자의 뜻은 **화면 구성과 칸 배치**였음(Claude가 잘못 이해)
4. 배치안 3개를 그림으로 보여 주고 사용자가 고름 → 폼은 "설정 행" 방식, 목록은 "설정 요약 표"로 다시 만듦. 2단계의 칸 너비·2열 배치는 이때 대체됨
5. 반 상세를 폼과 같은 카드·행 모양으로 통일(frontend-design 스킬로 설계)
6. 스킬 사용 규칙을 정해 `.claude/`에 반영, 개인 메모리 정리

교훈: "디자인해 줘"가 배치를 말하는지 동작을 말하는지 애매하면, 고치기 전에 배치안(그림)부터 보여 주고 고르게 합니다.

## 기기별 사용 장면 (진단 기준)
| 화면 | 모바일 | PC |
|---|---|---|
| 반 목록 | 강사: 수업 중 담당 반을 찾아 들어감 | 원장: 반 전체를 훑고 설정을 비교하거나 새 반 만들기 |
| 반 상세 | 강사: 입장·제출 시간을 빨리 확인 | 원장: 설정 확인 후 수정으로 |
| 반 수정 | 원장: 이동 중 유예 시간 하나 고치고 저장 | 원장: 이름과 설정 몇 개 고치고 저장 |

## 최종 화면 구성
- **반 목록**: 페이지 머리(제목 "반", "n개 반", 오른쪽 "반 만들기"). PC는 표(반 이름·설명 / 제출 시간 "시작 10분 전 · 종료 10분 후" / 사진 "5장 · 장당 10MB", 행 전체 링크). 모바일은 같은 정보의 카드. 빈 상태는 `EmptyState`(관리자에게 "반 만들기")
- **반 만들기·반 수정(같은 배치)**: `FormCard` 3개. "기본 정보"(이름·설명이 카드 너비, 길이 안내는 라벨 줄 오른쪽) / "제출 시간"·"사진"(카드 제목 + 한 줄 설명, `SettingRow`: 왼쪽 라벨·설명·오류, 오른쪽 숫자 칸 모바일 80px·PC 96px + 단위). 버튼은 PC 오른쪽 [취소][저장], 모바일은 하단 탭 위 고정 저장
- **반 상세**: 페이지 머리(반 이름·설명, 관리자에게 "반 수정") + 폼과 같은 "제출 시간"·"사진" 카드의 읽기 전용 행. 값은 폼 숫자 칸과 같은 가로 위치(1280px에서 오른쪽 끝 883px로 일치). 마지막 수정 시각은 카드 아래 오른쪽
- **폼 동작**: 저장 실패 시 첫 오류 칸으로 포커스, 고친 칸의 오류는 바로 지움(`useFieldErrors`), 모바일 고정 영역에 가려지지 않게 `html` `scroll-padding`, 오류 칸 빨간 테두리, "바뀐 내용이 없습니다"는 중립 안내
- **공통**: 페이지 머리·뒤로 링크·스켈레톤·빈 상태 컴포넌트, 강사 화면 404(`not-found.tsx`), 메뉴 "반 관리" → "반" + 아이콘

## 진단표와 결과
| # | 화면·위치 | 기기 | 문제 | 범위 | 결과 |
|---|---|---|---|---|---|
| 1 | 반 상세·수정 404 | 둘 다 | Next 기본 영어 404, 사이드바·탭 없음 | 공통 | 고침: `teacher/dashboard/not-found.tsx` |
| 2 | 반 수정 저장 버튼 | 모바일 | 첫 화면에서 하단 탭에 가림 | 화면 | 고침: `FormFooter` 모바일 sticky |
| 3 | "바뀐 내용이 없습니다" | 둘 다 | 빨간 오류색 + `role="alert"`, 버튼과 멂 | 화면 | 고침: `FormNotice`(중립, `role="status"`), 버튼 바로 위 |
| 4 | 반 상세 설정 | PC | 이름과 값 500px 떨어짐, 단위가 라벨 괄호 속 | 화면 | 고침 → 5단계에서 카드·행 모양으로 다시 바꿈 |
| 5 | 폼 설정 칸 묶음 | 둘 다 | 묶음 제목이 약함, 범위는 틀린 뒤에만 보임 | 공통 | 고침 → 4단계에서 `FormCard`·`SettingRow`로 다시 바꿈 |
| 6 | 페이지 머리 | 둘 다 | h1만, 주요 버튼이 따로 한 줄 | 공통 | 고침: `PageHeader` |
| 7 | 버튼·뒤로 링크 | 둘 다 | 클래스 문자열 복사 | 토큰·공통 | 고침: `.btn-*`, `.link-back`, `BackLink` |
| 8 | 로딩 | 둘 다 | "불러오는 중…" 글자 | 공통 | 고침: 스켈레톤 + `LoadingRegion`. Suspense 경계 위치는 그대로 |
| 9 | 반 목록 | PC | 2열 카드 격자, 들쑥날쑥 | 화면 | 고침 → 4단계에서 설정 요약 표로 다시 바꿈 |
| 10 | 빈 상태 | 둘 다 | 회색 문장만 | 공통 | 고침: `EmptyState`. 브라우저로는 확인 안 함 |
| 11 | 이름 불일치 | 둘 다 | "현재 설정" vs "수업 설정" | 화면 | 고침 → 상세에서 이 제목 자체를 없앰(카드 제목과 중복) |
| 12 | 폼 상자·버튼 | 둘 다 | 이중 여백, PC 저장 버튼 꽉 참, 취소 없음 | 화면 | 고침 → 최종: 묶음 카드, PC 오른쪽 [취소][저장] |
| 13 | 글자 기본값 | 둘 다 | keep-all 없음, 제목 700 | 토큰 | 고침 |
| 추가 | 입력칸 너비 | 둘 다 | 숫자 칸이 너무 넓고 단위·화살표가 겹침 | 토큰 | 고침: `.field-number`(화살표 숨김, 단위 칸 밖) → 최종 모바일 80px·PC 96px |
| 추가 | 폼 동작 (ui-ux-pro-max `ux` 지침) | 둘 다 | 실패 후 오류 칸으로 이동 없음 등 | 공통·토큰 | 고침: `useFieldErrors`, `scroll-padding`, 오류 칸 테두리 |
| 추가 | 화면 구성 (사용자 요청) | 둘 다 | 폼 칸 너비 제각각·설명이 칸 아래로 흐름, 목록이 비어 보임 | 공통·화면 | 고침: 위 "최종 화면 구성" |
| 추가 | 상세 통일 (사용자 요청) | 둘 다 | 상세만 다른 모양 | 화면 | 고침: 폼과 같은 카드·행 |

## 디자인 결정 (design-guide.md 5장, tech-stack.md에 반영)
| 항목 | 결정 |
|---|---|
| 색 분위기 | 짙은 청록 `#0f766e` + 따뜻한 회색. 보조 글자 `#6b645e`, 오류 `#b91c1c`(후보값은 바탕 위 4.5:1 미만이라 진하게) |
| 메뉴 구조 | 반 중심 계층. 이번에는 메뉴 이름 "반"과 아이콘만 적용 |
| 아이콘 | `lucide-react` |
| 글꼴 | Pretendard 자체 호스팅, 동적 부분집합 CSS import(woff2 92개). `next/font/local`은 2MB 한 파일이라 바꿈 |
| 컴포넌트 라이브러리 | 넣지 않음 |
| 폼 배치 | 설정 행 방식(묶음 카드 + 라벨 왼쪽·숫자 칸 오른쪽) |
| 목록 배치 | PC 설정 요약 표, 모바일 같은 정보의 카드 |
| 필수 표시 | `*` 대신 선택 칸에만 "(선택)" |

## 스킬 사용 규칙 (사용자 결정, `.claude/rules/ui.md`·`/ui-polish`·`/next-plan`에 반영)
- UI 레이아웃 설계: anthropics/skills의 `example-skills:frontend-design`만
- CSS 설계: `ui-ux-pro-max:ui-ux-pro-max`만
- 그 밖의 스킬은 쓰지 않음. 정해 둔 색·글꼴은 스킬이 다시 고르지 않음
- 이번 세션의 스킬 사용: 폼 동작 점검에 ui-ux-pro-max(`ux` 영역·Next.js 스택 검색), 반 상세 통일에 frontend-design. 목록·폼 배치안은 ui-ux-pro-max 검색에서 맞는 패턴을 찾지 못해 일반 지침을 바탕으로 Claude가 설계(규칙을 정하기 전)

## 만들거나 고친 파일 (사용자 요청으로 모두 Claude 작성)
| 파일 | 내용 |
|---|---|
| package.json, pnpm-lock.yaml | `lucide-react`, `pretendard` 추가 (Claude가 `pnpm add` 실행) |
| src/app/globals.css | 색 토큰, 글꼴, keep-all, reduced-motion, `scroll-padding`, 컴포넌트 클래스(`.btn-*`, `.link-back`, `.field-*`, `.field-number`, `.panel`, `.skeleton`) |
| src/app/layout.tsx | Pretendard CSS import |
| src/components/ui/page-header.tsx, empty-state.tsx, skeleton.tsx | `PageHeader`, `BackLink`(제네릭 `Route<T>`), `EmptyState`, `Skeleton`, `LoadingRegion` |
| src/app/teacher/dashboard/not-found.tsx | 강사 화면 404 |
| src/app/teacher/dashboard/nav-items.ts, staff-nav.tsx, layout.tsx | 메뉴 "반", 아이콘(문자열 키), 로고 굵기 |
| src/app/teacher/dashboard/classes/class-setting-display.ts | 설정 라벨·단위·설명, 묶음(id·제목·설명), 범위·목록 요약 문구 |
| src/app/teacher/dashboard/classes/class-form-fields.tsx | `useFieldErrors`, `describedBy`, `FormCard`, `SettingRow`, `SettingFieldsets`, `ClassInfoFields`, `FormFooter`, `FormNotice`. `ResetOnLeave`는 그대로 |
| src/app/teacher/dashboard/classes/page.tsx | 반 목록: 표(PC)·카드(모바일), 빈 상태, 스켈레톤 |
| src/app/teacher/dashboard/classes/[classId]/page.tsx | 반 상세: 카드·읽기 전용 행 |
| src/app/teacher/dashboard/classes/[classId]/edit/page.tsx, edit-class-form.tsx | 반 수정. `key`·`ResetOnLeave`·`useActionState`·`bind` 그대로 |
| src/app/teacher/dashboard/classes/new/page.tsx, create-class-form.tsx | 반 만들기, 같은 부품 |
| src/lib/classes.ts | `ClassListItem`에 설정 4개, `listActiveClasses` select 컬럼 4개 추가(`where` 권한 조건 그대로, 사용자가 목록 표를 고르며 승인) |
| .claude/design/design-guide.md | 5장 결정 기록, 공통 모양 위치, 폼 원칙 |
| .claude/rules/tech-stack.md | 아이콘·글꼴 행 |
| .claude/rules/ui.md | 디자인 스킬 사용 규칙 |
| .claude/skills/ui-polish/SKILL.md, next-plan/SKILL.md | 레이아웃·CSS 설계 전에 부를 스킬 |
| 개인 메모리(`~/.claude/projects/.../memory/`) | 사용자 요청으로 모두 삭제(학습 방식은 `typing-practice.md`에 그대로 있음) |

Server Action, Zod 스키마, 권한 확인, DB는 바꾸지 않았습니다.

## 새로 배운 개념
- 레이아웃은 화면을 옮겨도 다시 그려지지 않음(`04-glossary.md` Layout). 사이드바에 데이터를 두면 저장 후 갱신이 필요함
- 서버 컴포넌트에서 클라이언트 컴포넌트로 함수(아이콘 컴포넌트)는 props로 넘길 수 없음 → 문자열 키로 넘기고 클라이언트에서 고름
- `typedRoutes`에서 템플릿 리터럴 주소를 받는 컴포넌트는 `<Link>`처럼 `Route<T>` 제네릭으로 받아야 함
- `not-found.tsx`는 가장 가까운 상위 세그먼트의 것이 쓰이고 그 레이아웃 안에 그려짐. 스트리밍이 시작된 뒤면 상태 코드는 200 (`not-found.md`)
- 같은 우선순위의 CSS 클래스는 뒤에 정의된 것이 이김(`.field-number`를 `.field-input` 뒤에 둠)
- 표 열 너비는 `table-fixed` + `th` 너비로 고정해야 긴 내용이 다른 열을 밀지 않음
- 개발 서버가 `globals.css` 변경을 늦게 반영할 때가 있음(tsx는 바로 반영). 다시 불러오면 반영되고, 패키지를 새로 설치했을 때는 서버를 다시 켜야 했음

## 확인
- `pnpm lint`, `pnpm typecheck`, `pnpm build`: 마지막 변경 후 모두 통과 (Claude 실행)
- `pnpm test`: 14개 통과 (새 테스트 없음)
- 브라우저(Playwright, 관리자): 1280·390px로 목록·상세·수정·만들기(PC) 최종 캡처(`.playwright-mcp/ui-v3/`), 768px는 중간 단계에서만 확인. 390px 가로 넘침 없음
- 저장 실패(브라우저 검사 끄고 999 입력): 첫 오류 칸 포커스, 칸이 하단 저장 줄에 가려지지 않음, 고친 칸 오류 즉시 사라짐 확인. 변경 없이 저장 → 중립 안내. DB 값은 바뀌지 않음
- Tab 순서와 포커스 테두리: 중간 단계에서 확인, 최종 배치([취소][저장] 순서)에서는 다시 확인 안 함
- 강사 화면, 모바일 반 만들기, 빈 상태: 브라우저로 확인 안 함

## 남은 일 / 다음 세션에서 할 일
- [ ] (UI) 사이드바 "반" 아래 담당 반 목록. 레이아웃은 다시 그려지지 않으므로 반 만들기·수정 액션에 `refresh()` 또는 `revalidatePath` 필요 → `/next-plan`에서
- [ ] (UI) 반 안의 탭(기록·학생·출석·설정): 두 번째 탭 기능이 생길 때. 관리 메뉴 묶음(원장만)도 첫 관리 화면이 생길 때
- [ ] (기능) Zod 오류 문구 라벨이 옛 이름("제출 유예 시간(분): …")이라 화면 라벨("제출 유예")과 다름 → `class-schemas.ts`
- [ ] (기능) 저장 성공 알림("저장했습니다"): redirect 주소나 액션 수정 필요
- [ ] (UI, 사용자 결정 필요) 저장하지 않은 변경 경고: 브라우저 확인창을 띄우는 동작 변경이라 보류. Claude 추천은 "넣지 않음"
- [ ] (UI) 강사 계정으로 목록·상세·404, 모바일 반 만들기, 빈 상태, 최종 배치의 Tab 순서 확인
- [ ] (UI) 오늘 수업 화면, 로그인 화면, 모바일 헤더, 사이드바 이름·역할 줄 중복을 `/ui-polish`로
- [ ] (UI) iPhone 하단 여백: `viewport-fit=cover` + 하단 탭·`FormFooter`의 `env(safe-area-inset-bottom)`
- [ ] `.playwright-mcp/` 캡처 폴더를 git에서 제외할지 정하기
- 이전 기능 세션(2026-12-05-01)에서 넘어온 일:
- [ ] 수정 후 반 목록에 바뀐 이름이 바로 보이는지 따로 확인하지 않음. 안 보이면 `revalidatePath` 검토
- [ ] 다음 세션: 반 보관(`archivedAt`, 관리자만), 보관된 반 목록·상세 표시 방법
- [ ] `new/actions.ts`도 `readFields`를 쓰도록 정리(지금은 반복문 사본)
- [ ] 감사 로그(`audit_logs`) 만들기: 반 생성·수정(바뀐 칸과 전후 값, 바꾼 사람) 기록. 지금은 `logger.info`만
- [ ] 담당 강사 지정(C4), 강사 계정 관리(C3), QR 토큰 재발급(C5)
- [ ] 강사 세션으로 Server Action(`createClassAction`, `updateClassAction`) 직접 호출 거부 확인
- [ ] DB를 쓰는 테스트를 만들 때 테스트 DB 마이그레이션 방법 정하기. `updateClass`(바뀜/안 바뀜)는 DB 테스트 후보
- [ ] v1 이전 계획에 반영: v1 `class_setting_versions`는 반마다 최신 버전 값만 `classes` 컬럼으로 가져옴
- [ ] `date` 파서와 KST 경계 테스트, 수업 자동 열기·닫기 방식, 로그인 시도 제한 429 확인, 비밀번호 변경·계정 정지, v1 강사 `loginId` 확인, ESLint `consistent-type-imports`
