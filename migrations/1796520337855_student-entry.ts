import { sql, type Kysely } from "kysely";

// 학생 입장(2026-12-06): PIN 시도 제한, 학생 세션, 입실 기록.

export async function up(db: Kysely<unknown>): Promise<void> {
  // PIN 시도 제한은 학생 기준입니다(학원 와이파이는 학생들이 같은 IP라 IP 기준은 반 전체를 막음).
  // 연속 5번 틀리면 pinLockedUntil까지 입장할 수 없습니다. 맞히거나 PIN을 재설정하면 풀립니다.
  await sql`
    ALTER TABLE "students"
      ADD COLUMN "pinFailedCount" integer NOT NULL DEFAULT 0,
      ADD COLUMN "pinLockedUntil" timestamptz
  `.execute(db);

  // 학생 세션. 쿠키에는 무작위 토큰만 두고 DB에는 SHA-256 해시만 저장합니다(원본 저장 안 함).
  // 세션은 한 수업(반 + 수업 시작 시각)에 묶이고 그 수업의 제출 마감(expiresAt)에 끝납니다.
  // 여러 기기 동시 사용을 허용하므로 학생·수업당 여러 행이 있을 수 있습니다(2026-12-06 결정).
  await sql`
    CREATE TABLE "student_sessions" (
      "id"         text PRIMARY KEY DEFAULT gen_random_uuid()::text,
      "tokenHash"  text NOT NULL UNIQUE,
      "studentId"  text NOT NULL REFERENCES "students" ("id") ON DELETE CASCADE,
      "classId"    text NOT NULL REFERENCES "classes" ("id") ON DELETE CASCADE,
      "classStart" timestamptz NOT NULL,
      "expiresAt"  timestamptz NOT NULL,
      "revokedAt"  timestamptz,
      "createdAt"  timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  // 출석(입실·퇴실). 한 학생이 한 수업(반 + 수업 시작 시각)에 한 줄입니다.
  // entryAt은 그 수업에 처음 입장한 시각입니다. 다시 입장해도 바뀌지 않습니다.
  // exitAt·exitSource는 퇴실 기능(다음 세션)에서 채웁니다: manual(학생이 퇴실), auto(수업 끝 자동).
  // 반·학생을 지워도 출석이 함께 지워지지 않게 RESTRICT입니다(1년 보관, data-safety.md).
  await sql`
    CREATE TABLE "attendances" (
      "id"         text PRIMARY KEY DEFAULT gen_random_uuid()::text,
      "classId"    text NOT NULL REFERENCES "classes" ("id") ON DELETE RESTRICT,
      "studentId"  text NOT NULL REFERENCES "students" ("id") ON DELETE RESTRICT,
      "classStart" timestamptz NOT NULL,
      "classEnd"   timestamptz NOT NULL,
      "entryAt"    timestamptz NOT NULL,
      "exitAt"     timestamptz,
      "exitSource" text,
      "createdAt"  timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "attendances_class_student_start_key" UNIQUE ("classId", "studentId", "classStart"),
      CONSTRAINT "attendances_exit_source_check" CHECK ("exitSource" IN ('manual', 'auto')),
      CONSTRAINT "attendances_time_check" CHECK ("classStart" < "classEnd")
    )
  `.execute(db);

  // 반의 날짜별 출석 조회(강사 화면, 월간 내보내기)
  await sql`
    CREATE INDEX "attendances_classId_classStart_idx" ON "attendances" ("classId", "classStart")
  `.execute(db);
  await sql`
    CREATE INDEX "attendances_studentId_idx" ON "attendances" ("studentId")
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE "attendances"`.execute(db);
  await sql`DROP TABLE "student_sessions"`.execute(db);
  await sql`
    ALTER TABLE "students" DROP COLUMN "pinLockedUntil", DROP COLUMN "pinFailedCount"
  `.execute(db);
}
