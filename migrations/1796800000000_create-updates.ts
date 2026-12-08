import { sql, type Kysely } from "kysely";

// 업데이트 게시판(2026-12-08). 관리자가 서비스 변경 사항을 쓰고 강사·관리자가 읽습니다.
// - 글은 지우지 않고 고치기만 합니다(사용자 결정). 새 글 배지는 createdAt 기준이라 고쳐도 다시 새 글이 되지 않습니다.
// - appliedOn은 KST 날짜(date)입니다. 시각이 없어 시간대에 흔들리지 않습니다.
// - targetPage는 코드의 고정 목록 키입니다(null이면 전체 서비스). 목록 검증은 앱에서 합니다.
// - update_reads: 계정마다 "여기까지 읽었다"는 시각 한 줄. 목록을 열면 지금 시각으로 올립니다.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE "updates" (
      "id"         text PRIMARY KEY DEFAULT gen_random_uuid()::text,
      "title"      text NOT NULL,
      "body"       text NOT NULL,
      "changeType" text NOT NULL,
      "version"    text,
      "appliedOn"  date NOT NULL,
      "targetPage" text,
      "createdBy"  text REFERENCES "user" ("id") ON DELETE SET NULL,
      "createdAt"  timestamptz NOT NULL DEFAULT now(),
      "updatedAt"  timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);
  await sql`CREATE INDEX "updates_appliedOn_idx" ON "updates" ("appliedOn" DESC, "createdAt" DESC)`.execute(db);
  await sql`
    CREATE TABLE "update_reads" (
      "userId"     text PRIMARY KEY REFERENCES "user" ("id") ON DELETE CASCADE,
      "lastReadAt" timestamptz NOT NULL
    )
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE "update_reads"`.execute(db);
  await sql`DROP TABLE "updates"`.execute(db);
}
