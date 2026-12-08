import { sql, type Kysely } from "kysely";

// 보호자 링크(2026-12-08). 보호자가 로그인 없이 링크로 자녀의 입퇴실 기록만 봅니다.
// - 학생 한 명에 링크 하나입니다. 다시 발급하면 같은 행의 해시를 덮어써 예전 링크가 바로 끊깁니다.
// - 토큰 원본은 저장하지 않습니다(SHA-256 해시만, permissions.md). 주소는 발급 직후 한 번만 보여 줍니다.
// - 만료 시각은 없습니다(사용자 결정). 폐기하면 revokedAt을 채웁니다.
// - studentId는 RESTRICT: 학생을 지우지 않는 규칙을 DB에서도 지킵니다.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE "guardian_links" (
      "id"             text PRIMARY KEY DEFAULT gen_random_uuid()::text,
      "studentId"      text NOT NULL UNIQUE REFERENCES "students" ("id") ON DELETE RESTRICT,
      "tokenHash"      text NOT NULL UNIQUE,
      "createdBy"      text REFERENCES "user" ("id") ON DELETE SET NULL,
      "createdAt"      timestamptz NOT NULL DEFAULT now(),
      "revokedAt"      timestamptz,
      "lastAccessedAt" timestamptz
    )
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE "guardian_links"`.execute(db);
}
