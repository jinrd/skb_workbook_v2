import { sql, type Kysely } from "kysely";

// 반 설정을 버전 테이블에서 classes 컬럼으로 옮깁니다(2026-12-05 결정).
// 기록은 반 단위로 보고, 설정은 제출하는 순간에만 확인하므로 과거 설정을 다시 볼 일이 없습니다.
// 누가 언제 바꿨는지는 감사 로그(audit_logs)가 맡습니다.

export async function up(db: Kysely<unknown>): Promise<void> {
  // 기본값은 v1과 같습니다(입장 허용 10분, 제출 유예 10분, 사진 5개, 10MB).
  // 범위는 이전 class_setting_versions CHECK와 같습니다.
  await sql`
    ALTER TABLE "classes"
      ADD COLUMN "preEntryMinutes"       integer NOT NULL DEFAULT 10,
      ADD COLUMN "gracePeriodMinutes"    integer NOT NULL DEFAULT 10,
      ADD COLUMN "maxFilesPerSubmission" integer NOT NULL DEFAULT 5,
      ADD COLUMN "maxFileSizeMb"         integer NOT NULL DEFAULT 10,
      ADD CONSTRAINT "classes_preEntryMinutes_check" CHECK ("preEntryMinutes" BETWEEN 0 AND 120),
      ADD CONSTRAINT "classes_gracePeriodMinutes_check" CHECK ("gracePeriodMinutes" BETWEEN 0 AND 120),
      ADD CONSTRAINT "classes_maxFilesPerSubmission_check" CHECK ("maxFilesPerSubmission" BETWEEN 1 AND 20),
      ADD CONSTRAINT "classes_maxFileSizeMb_check" CHECK ("maxFileSizeMb" BETWEEN 1 AND 50)
  `.execute(db);

  // 반마다 가장 최근 버전의 값을 복사합니다. 이전 버전들(이력)은 옮기지 않습니다.
  await sql`
    UPDATE "classes" AS c
    SET "preEntryMinutes"       = v."preEntryMinutes",
        "gracePeriodMinutes"    = v."gracePeriodMinutes",
        "maxFilesPerSubmission" = v."maxFilesPerSubmission",
        "maxFileSizeMb"         = v."maxFileSizeMb"
    FROM (
      SELECT DISTINCT ON ("classId") *
      FROM "class_setting_versions"
      ORDER BY "classId", "version" DESC
    ) AS v
    WHERE c."id" = v."classId"
  `.execute(db);

  await sql`DROP TABLE "class_setting_versions"`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  // 이전 마이그레이션(create-class-tables)과 같은 정의로 다시 만듭니다.
  await sql`
    CREATE TABLE "class_setting_versions" (
      "id"                    text PRIMARY KEY DEFAULT gen_random_uuid()::text,
      "classId"               text NOT NULL REFERENCES "classes" ("id") ON DELETE CASCADE,
      "version"               integer NOT NULL,
      "preEntryMinutes"       integer NOT NULL DEFAULT 10,
      "gracePeriodMinutes"    integer NOT NULL DEFAULT 10,
      "maxFilesPerSubmission" integer NOT NULL DEFAULT 5,
      "maxFileSizeMb"         integer NOT NULL DEFAULT 10,
      "changedById"           text NOT NULL REFERENCES "user" ("id") ON DELETE RESTRICT,
      "createdAt"             timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "class_setting_versions_classId_version_key" UNIQUE ("classId", "version"),
      CONSTRAINT "class_setting_versions_version_check" CHECK ("version" >= 1),
      CONSTRAINT "class_setting_versions_preEntryMinutes_check" CHECK ("preEntryMinutes" BETWEEN 0 AND 120),
      CONSTRAINT "class_setting_versions_gracePeriodMinutes_check" CHECK ("gracePeriodMinutes" BETWEEN 0 AND 120),
      CONSTRAINT "class_setting_versions_maxFilesPerSubmission_check" CHECK ("maxFilesPerSubmission" BETWEEN 1 AND 20),
      CONSTRAINT "class_setting_versions_maxFileSizeMb_check" CHECK ("maxFileSizeMb" BETWEEN 1 AND 50)
    )
  `.execute(db);

  // 현재 값을 version 1로 되돌립니다. 바꾼 사람 기록이 없으므로 가장 먼저 만든 관리자로 채웁니다.
  // 관리자가 없는데 반이 있으면 NOT NULL 제약으로 실패하고 멈춥니다(데이터를 지어내지 않음).
  await sql`
    INSERT INTO "class_setting_versions"
      ("classId", "version", "preEntryMinutes", "gracePeriodMinutes",
       "maxFilesPerSubmission", "maxFileSizeMb", "changedById")
    SELECT c."id", 1, c."preEntryMinutes", c."gracePeriodMinutes",
           c."maxFilesPerSubmission", c."maxFileSizeMb",
           (SELECT u."id" FROM "user" AS u WHERE u."role" = 'admin' ORDER BY u."createdAt" LIMIT 1)
    FROM "classes" AS c
  `.execute(db);

  await sql`
    ALTER TABLE "classes"
      DROP COLUMN "preEntryMinutes",
      DROP COLUMN "gracePeriodMinutes",
      DROP COLUMN "maxFilesPerSubmission",
      DROP COLUMN "maxFileSizeMb"
  `.execute(db);
}
