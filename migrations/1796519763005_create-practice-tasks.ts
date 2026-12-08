import { sql, type Kysely } from "kysely";

// 반별 연습 과제(2026-12-06). v1 practice_goals에 해당합니다.
// - 지우지 않고 숨기기만 합니다(hiddenAt). 나중에 제출 기록이 과제 id를 가리킵니다.
// - 기록은 과제 id로 묶습니다. 이름을 바꿔도 화면·Excel·PDF가 같은 과제로 집계합니다
//   (v1은 화면마다 지금 이름/제출 당시 이름으로 묶어 합계가 달랐음).
// - 순서는 sortOrder(작을수록 위). 같은 값이 생겨도 id로 순서를 고정합니다.

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE "practice_tasks" (
      "id"        text PRIMARY KEY DEFAULT gen_random_uuid()::text,
      "classId"   text NOT NULL REFERENCES "classes" ("id") ON DELETE CASCADE,
      "name"      text NOT NULL,
      "sortOrder" integer NOT NULL,
      "hiddenAt"  timestamptz,
      "createdAt" timestamptz NOT NULL DEFAULT now(),
      "updatedAt" timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "practice_tasks_name_check" CHECK (length(btrim("name")) BETWEEN 1 AND 40)
    )
  `.execute(db);

  // 같은 반 안에서 이름이 겹치지 않게 합니다. 숨긴 과제도 포함합니다(다시 쓸 때 겹치지 않게).
  // 이름은 앱이 NFC·공백 정리를 한 뒤 저장합니다.
  await sql`
    CREATE UNIQUE INDEX "practice_tasks_classId_name_key"
      ON "practice_tasks" ("classId", "name")
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE "practice_tasks"`.execute(db);
}
