import { sql, type Kysely } from "kysely";

// 퇴실과 자동 퇴실(2026-12-08).
// closesAt: 그 수업의 제출 마감(수업 끝 + 제출 유예). 자동 퇴실 시각으로 씁니다(v1과 같음, 사용자 결정).
// 입장할 때의 값을 남겨 두어, 나중에 반의 제출 유예를 바꿔도 지난 수업의 자동 퇴실 시각이 바뀌지 않습니다.
// 기존 행은 수업 끝 + 지금 반의 제출 유예로 채웁니다(개발 DB에만 있음).
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE "attendances" ADD COLUMN "closesAt" timestamptz`.execute(db);
  await sql`
    UPDATE "attendances" AS a
       SET "closesAt" = a."classEnd" + make_interval(mins => c."gracePeriodMinutes")
      FROM "classes" AS c
     WHERE c."id" = a."classId"
  `.execute(db);
  await sql`ALTER TABLE "attendances" ALTER COLUMN "closesAt" SET NOT NULL`.execute(db);
  await sql`
    ALTER TABLE "attendances"
      ADD CONSTRAINT "attendances_closes_check" CHECK ("closesAt" >= "classEnd"),
      -- 퇴실 시각과 방식은 함께 있거나 함께 없습니다.
      ADD CONSTRAINT "attendances_exit_pair_check" CHECK (("exitAt" IS NULL) = ("exitSource" IS NULL))
  `.execute(db);
  // 매일 밤 자동 퇴실 작업이 찾는 행(아직 퇴실 안 함)만 담는 인덱스
  await sql`
    CREATE INDEX "attendances_open_closesAt_idx" ON "attendances" ("closesAt") WHERE "exitAt" IS NULL
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP INDEX "attendances_open_closesAt_idx"`.execute(db);
  await sql`
    ALTER TABLE "attendances"
      DROP CONSTRAINT "attendances_exit_pair_check",
      DROP CONSTRAINT "attendances_closes_check",
      DROP COLUMN "closesAt"
  `.execute(db);
}
