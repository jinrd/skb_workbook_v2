# 2026-12-06 세션 06: 연습 제출

## 목표
입장한 학생이 휴대폰에서 과제, 연습 시간, 메모, 사진을 제출하고, 이번 수업에 낸 기록을 보고 지울 수 있게 합니다. 사진은 `ATTACHMENT_DIR`(운영은 NAS)에 저장합니다.

## 구현한 것
- `/student`에 연습 제출 폼과 "이번 수업 제출" 목록을 붙였습니다.
  - 과제는 이 반의 숨기지 않은 과제만 정한 순서대로 보입니다. 과제가 하나뿐이면 미리 골라 둡니다. 과제가 없으면 "강사에게 말하세요" 안내만 보입니다.
  - 연습 시간은 시간·분 두 칸이고 기본값이 없습니다. 빠른 버튼(30분, 1시간, 1시간 30분, 2시간)이 있고, 1분~12시간까지 받습니다.
  - 사진은 1장 이상 필수입니다. 고르는 즉시 휴대폰에서 긴 변 2048px JPEG로 줄이고, 미리보기와 빼기 버튼을 보여 줍니다. 장수·용량은 반 설정을 따릅니다.
  - 칸마다 오류를 보여 주고, 고치면 그 칸의 오류가 사라집니다. 성공하면 칸을 모두 비우고 "제출했습니다" 안내를 보입니다.
  - 목록에는 과제, 시간, 사진 장수, 제출 시각, 메모가 나옵니다. 휴지통 → 펼침 확인으로 지웁니다.
- 서버 확인(`src/lib/submissions.ts`)
  - 세션의 수업이 지금 열린 수업과 같은지 확인합니다. 마감이 지났거나 반이 보관됐으면 거부합니다.
  - 과제가 이 반의 것이고 숨기지 않았는지, 사진 장수와 용량, JPEG인지(앞부분 바이트와 크기 정보)를 다시 봅니다.
  - 사진 파일을 먼저 쓰고(임시 파일 → rename) DB를 한 트랜잭션으로 넣습니다. DB가 실패하면 사진 폴더를 지웁니다.
  - 지우기는 본인의 이번 수업 제출만, 마감 전까지만 됩니다. DB를 지운 뒤 사진 폴더를 지웁니다.
- 저장 경로는 `YYYY/MM/<제출 id>/<사진 id>.jpg`(KST 제출 월)입니다. 학생 이름은 경로에 넣지 않습니다.

## 만들거나 고친 파일
| 파일 | 작성 | 내용 |
|---|---|---|
| migrations/1796522549352_create-submissions.ts | Claude | `submissions`(반·학생·과제 FK RESTRICT, 연습 시간 1~720분, 메모 500자), `submission_photos`(CASCADE, 순서, 경로, 크기, 가로·세로) |
| src/lib/db-types.ts | Claude(codegen) | 새 테이블 타입 |
| src/lib/jpeg.ts, jpeg.test.ts | Claude | JPEG 머리 확인과 가로·세로 읽기 |
| src/lib/submission-schemas.ts, .test.ts | Claude | 연습 시간(시간·분 → 분), 메모, 시간 글자, 사진 줄이기 상수 |
| src/lib/attachment-store.ts | Claude | 저장소 루트(개발 기본 `.data/attachments`, 운영은 필수), 저장소 밖 경로 거부, 폴더 쓰기·지우기 |
| src/lib/submissions.ts | Claude | 제출, 이번 수업 내 제출 목록, 지우기, 폼 옵션 |
| src/app/student/submit-form.tsx | Claude | 제출 폼(사진 줄이기 포함) |
| src/app/student/my-submissions.tsx | Claude | 이번 수업 제출 목록과 지우기 확인 |
| src/app/student/actions.ts | Claude | `submitAction`, `deleteSubmissionAction` |
| src/app/student/page.tsx | Claude | 폼과 목록을 붙이고 "준비 중" 문구 삭제 |
| src/lib/env.ts, env.example | Claude | `ATTACHMENT_DIR` |
| next.config.ts | Claude | `experimental.serverActions.bodySizeLimit: "64mb"` |
| .gitignore | Claude | `/.data/` |
| .claude/rules/tech-stack.md | Claude | 사진 줄이기 결정 행, sharp 보류 |
| .claude/rules/permissions.md | Claude | 연습 제출 규칙 |

## 새로 배운 개념
- Server Action 본문 한도는 기본 1MB이고 `experimental.serverActions.bodySizeLimit`로 바꿉니다. multipart 경계 바이트도 포함됩니다. (`node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/serverActions.md`)
- 사진을 `<img>`로 열어 canvas에 다시 그리면 브라우저가 회전 정보를 반영하고, 결과 JPEG에는 EXIF(위치정보)가 남지 않습니다.
- React Compiler lint(`react-hooks/refs`)는 렌더링 중 `ref.current =` 대입을 막습니다. effect 안에서 대입합니다.

## 확인
- `pnpm lint`: 통과
- `pnpm typecheck`: 통과
- `pnpm test`: 통과(12개 파일, 80개 테스트. 새로 jpeg 3개, submission-schemas 4개)
- `pnpm build`: 통과
- 개발 DB 스크립트(임시 반, 끝나고 삭제)
  - 정상 제출, 다른 수업 세션은 closed, 숨긴 과제 거부, 사진 0장·장수 초과·용량 초과·HTML 파일 거부, 마감 뒤 closed
  - 다른 학생 목록에 안 보임, 다른 학생은 지우기 missing, 마감 뒤 지우기 closed, 지우면 DB 행과 사진 폴더 모두 사라짐
  - 제출이 있는 과제는 DB에서 지울 수 없음(23503), 보관된 반은 closed
- 브라우저(Playwright Chromium, 390px)
  - 빈 제출 → 과제·시간·사진 오류, 고치면 오류가 사라짐
  - 6016×6016 JPEG(4.1MB) → 저장된 파일 2048×2048, 253KB, GPS 정보 없음
  - 제출 → 목록에 1건, 칸이 비워짐 → 지우기 → 목록 비고 파일도 사라짐
- Chromium은 HEIC를 열지 못해 "열 수 없는 사진" 안내가 나왔습니다. 아이폰 Safari에서 HEIC가 JPEG로 바뀌는지는 확인 안 함.
- 실제 휴대폰에서 제출, NAS(SMB) 경로 쓰기는 확인 안 함.

## 결정한 것
- 사진은 휴대폰에서 긴 변 2048px JPEG(품질 0.85)로 줄여 올립니다. 서버는 JPEG만 받고 다시 인코딩하지 않습니다(tech-stack.md 반영).
- 연습 시간은 시간·분 입력, 기본값 없음(v1의 "1시간 기본값" 오입력 방지).
- 사진 1장 이상 필수.
- 한 수업에 여러 번 제출, 마감 전까지 본인이 지울 수 있음(permissions.md 반영). 지우기는 감사 로그에 남기지 않고 앱 로그(id만)에 남깁니다.
- 사진 파일 이름은 무작위 id 그대로 둡니다(사용자 확인). NAS를 직접 열 일이 없고, 찾을 때는 DB의 `storagePath`로 찾습니다.
- 개발 저장소는 미니PC NAS의 dev 폴더를 맥에 마운트해 `ATTACHMENT_DIR`로 씁니다(사용자 설정, 쓰기 확인). VS Code에서 띄운 개발 서버는 macOS 네트워크 볼륨 권한이 없어 `EPERM`이 났습니다.
- 과제 이름 스냅샷은 두지 않고 과제 id로 묶습니다(과제는 숨기기만 하므로 이름을 늘 찾을 수 있음).

## 남은 일 / 다음 세션에서 할 일
- [ ] 강사가 제출물과 사진을 보고 내려받기(권한을 확인하는 사진 경로 `/api/photos/...`, 반 탭 "기록")
  - 학생 본인 목록에서도 사진을 볼 수 있게 이 경로를 함께 씁니다.
- [ ] 앱 시작 시 `ATTACHMENT_DIR` 마운트·쓰기 확인(tech-stack.md 요구, 아직 없음)
  - 저장소에 쓰지 못하면 학생 화면에 "사진을 저장하지 못했습니다" 안내를 보여 주기(지금은 브라우저 오류로 보임)
- [ ] 실제 아이폰(HEIC)·안드로이드에서 제출 확인(사용자, 배포 뒤로 미룸)
- [ ] 퇴실과 수업이 끝날 때 자동 퇴실(pg-boss 또는 cron 결정 필요)
- [ ] 강사 출석 화면, 출석 Excel
- [ ] 강사 화면에서 학생 PIN 잠금 상태 표시
- [ ] 한국어 404 화면
- [ ] 오래된 `student_sessions` 정리 정책
- [ ] 본인 비밀번호 변경, 관리자 비밀번호 재설정 스크립트
- [ ] 테스트 DB 마이그레이션과 DB 테스트 기반(입장·제출 로직을 자동 테스트로)
- [ ] 코드 정렬 도구 도입 여부(사용자 결정 필요)
- [ ] v1 데이터 이전 계획(v1 제출·Google Drive 사진 → `submissions`·NAS)

## UI 개선 후보
- 학생 화면이 길어졌습니다(입장 정보 → 제출 폼 → 목록 → 나가기 한 열). "제출 폼 / 제출 내역" 탭으로 나눌지 검토합니다(CLAUDE.md 예정 기능).
- 과제 선택이 라디오 카드 2열입니다. 고른 상태가 배경색만 달라 눈에 덜 띕니다(체크 표시 검토).
- 빠른 시간 버튼이 390px에서 두 줄로 나뉩니다.
- 사진 미리보기의 빼기 버튼(44px)이 작은 썸네일을 많이 가립니다.
- 사진 줄이는 동안 진행 표시가 버튼 글자("사진 준비 중…")뿐입니다.
- 제출 버튼이 폼 맨 아래라 긴 폼에서 손이 멉니다(하단 고정 검토).
- 제출 성공 안내가 버튼 위에 있어 칸을 비운 뒤 위치가 애매합니다.
- 오류 칸 처리(`clearError`)가 강사 폼의 `useFieldErrors`와 비슷한 별도 구현입니다. 공통으로 합치는 정리가 필요합니다.
- 앞 세션의 후보도 남아 있습니다: 404 화면, 폼 부품의 공통 위치 이동, 반 QR 크게 보기·인쇄, 아이콘 버튼 공통 클래스, 반 목록 열, 기본 탭.
