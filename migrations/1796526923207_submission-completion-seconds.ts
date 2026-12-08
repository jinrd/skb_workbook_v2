import { sql, type Kysely } from "kysely";

// "연습 시간"을 과제 완성 시간(초)으로 바로잡습니다(2026-12-06 사용자 확인).
// 학생이 과제를 한 번 끝내는 데 걸린 시간이고 짧을수록 좋습니다. v1도 시·분·초로 받았고 최고 기록은 가장 짧은 시간이었습니다.
// 학생별·과제별로 이 시간이 줄어드는지(추이)를 보는 것이 분석의 목적입니다.
// 1초 ~ 12시간. 기존 값(분)은 초로 바꿉니다(개발 DB에만 있음).
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE "submissions" DROP CONSTRAINT "submissions_duration_check"`.execute(db);
  await sql`ALTER TABLE "submissions" RENAME COLUMN "durationMinutes" TO "durationSeconds"`.execute(db);
  await sql`UPDATE "submissions" SET "durationSeconds" = "durationSeconds" * 60`.execute(db);
  await sql`
    ALTER TABLE "submissions" ADD CONSTRAINT "submissions_duration_check"
      CHECK ("durationSeconds" BETWEEN 1 AND 43200)
  `.execute(db);
  // 학생·과제별 추이(분석, PDF)
  await sql`CREATE INDEX "submissions_studentId_taskId_submittedAt_idx" ON "submissions" ("studentId", "taskId", "submittedAt")`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP INDEX "submissions_studentId_taskId_submittedAt_idx"`.execute(db);
  await sql`ALTER TABLE "submissions" DROP CONSTRAINT "submissions_duration_check"`.execute(db);
  await sql`UPDATE "submissions" SET "durationSeconds" = GREATEST(1, LEAST(720, "durationSeconds" / 60))`.execute(db);
  await sql`ALTER TABLE "submissions" RENAME COLUMN "durationSeconds" TO "durationMinutes"`.execute(db);
  await sql`
    ALTER TABLE "submissions" ADD CONSTRAINT "submissions_duration_check"
      CHECK ("durationMinutes" BETWEEN 1 AND 720)
  `.execute(db);
}
