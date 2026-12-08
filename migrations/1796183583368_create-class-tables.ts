import { sql, type Kysely } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  // 반. 삭제 대신 archivedAt을 채워 보관합니다(출석 기록 보존).
  // joinToken은 QR 입장 토큰입니다. QR을 다시 보여 줘야 해서 원본을 저장합니다.
  await sql`
    CREATE TABLE "classes" (
      "id"          text PRIMARY KEY DEFAULT gen_random_uuid()::text,
      "name"        text NOT NULL,
      "description" text,
      "joinToken"   text NOT NULL UNIQUE,
      "archivedAt"  timestamptz,
      "createdAt"   timestamptz NOT NULL DEFAULT now(),
      "updatedAt"   timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "classes_name_check" CHECK (length(btrim("name")) BETWEEN 1 AND 50)
    )
  `.execute(db);

  // 반 담당 강사(여러 명 가능). 반이나 강사 계정을 지우면 담당 관계만 함께 지웁니다.
  await sql`
    CREATE TABLE "class_teachers" (
      "classId"   text NOT NULL REFERENCES "classes" ("id") ON DELETE CASCADE,
      "userId"    text NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
      "createdAt" timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY ("classId", "userId")
    )
  `.execute(db);

  // 강사 한 명이 담당하는 반 목록을 찾을 때 씁니다.
  await sql`
    CREATE INDEX "class_teachers_userId_idx" ON "class_teachers" ("userId")
  `.execute(db);

  // 반 설정 이력. 설정을 바꾸면 행을 고치지 않고 version을 올린 새 행을 추가합니다.
  // 수업 회차가 버전 id를 가리켜 당시 설정을 보존합니다.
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
}

export async function down(db: Kysely<unknown>): Promise<void> {
  // 만든 순서의 반대로 지웁니다. "classes"를 참조하는 테이블을 먼저 지워야 합니다.
  await sql`DROP TABLE "class_setting_versions"`.execute(db);
  await sql`DROP TABLE "class_teachers"`.execute(db);
  await sql`DROP TABLE "classes"`.execute(db);
}
