import { sql, type Kysely } from "kysely";

// 사진 썸네일(2026-12-06 결정). 제출할 때 휴대폰에서 원본과 함께 긴 변 400px JPEG를 만들어 올립니다.
// 목록 화면은 썸네일을, 크게 보기·내려받기는 원본을 씁니다.
// 비워 둘 수 있습니다(v1에서 옮겨 온 사진처럼 썸네일이 없으면 원본을 보여 줌).
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE "submission_photos" ADD COLUMN "thumbPath" text UNIQUE`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE "submission_photos" DROP COLUMN "thumbPath"`.execute(db);
}
