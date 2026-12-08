import { sql, type Kysely } from "kysely";

// 학생 연습 제출(2026-12-06).
// - 한 수업(반 + 수업 시작 시각)에 여러 번 낼 수 있습니다. 그 수업 제출 마감 전까지 학생 본인이 지울 수 있습니다.
// - 과제는 id로 묶습니다(이름을 바꿔도 같은 과제로 집계). 이름 스냅샷은 두지 않습니다.
// - 제출과 사진은 1년에 한 번, 월간 내보내기가 끝난 기간만 정리합니다(data-safety.md, 2026-12-06 변경).
//   반·학생·과제 FK는 RESTRICT라 반·학생·과제를 지워도 제출이 함께 지워지지 않습니다.

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE "submissions" (
      "id"              text PRIMARY KEY,
      "classId"         text NOT NULL REFERENCES "classes" ("id") ON DELETE RESTRICT,
      "studentId"       text NOT NULL REFERENCES "students" ("id") ON DELETE RESTRICT,
      "taskId"          text NOT NULL REFERENCES "practice_tasks" ("id") ON DELETE RESTRICT,
      "classStart"      timestamptz NOT NULL,
      "durationMinutes" integer NOT NULL,
      "memo"            text,
      "submittedAt"     timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "submissions_duration_check" CHECK ("durationMinutes" BETWEEN 1 AND 720),
      CONSTRAINT "submissions_memo_check" CHECK ("memo" IS NULL OR length("memo") <= 500)
    )
  `.execute(db);

  // 반의 날짜별 기록(강사 화면, 월간 내보내기)과 학생별 기록(학생 상세, PDF)
  await sql`CREATE INDEX "submissions_classId_submittedAt_idx" ON "submissions" ("classId", "submittedAt")`.execute(db);
  await sql`CREATE INDEX "submissions_studentId_submittedAt_idx" ON "submissions" ("studentId", "submittedAt")`.execute(db);
  await sql`CREATE INDEX "submissions_taskId_idx" ON "submissions" ("taskId")`.execute(db);

  // 사진. 파일은 ATTACHMENT_DIR 아래 storagePath(상대 경로)에 있습니다. 형식은 JPEG 하나입니다
  // (휴대폰에서 긴 변 2048px로 줄여 올림, 2026-12-06 결정). 웹에 공개하지 않습니다.
  await sql`
    CREATE TABLE "submission_photos" (
      "id"           text PRIMARY KEY,
      "submissionId" text NOT NULL REFERENCES "submissions" ("id") ON DELETE CASCADE,
      "position"     integer NOT NULL,
      "storagePath"  text NOT NULL UNIQUE,
      "byteSize"     integer NOT NULL,
      "width"        integer NOT NULL,
      "height"       integer NOT NULL,
      "createdAt"    timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "submission_photos_position_key" UNIQUE ("submissionId", "position")
    )
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE "submission_photos"`.execute(db);
  await sql`DROP TABLE "submissions"`.execute(db);
}
