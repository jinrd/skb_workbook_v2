import { sql, type Kysely } from "kysely";

// 감사 로그: 누가 언제 무엇을 바꿨는지 남깁니다(2026-12-05 결정). 지우지 않고 계속 보관합니다.
// 반 설정은 버전을 남기지 않고 classes 컬럼을 고쳐 쓰므로, 변경 이력은 이 테이블이 맡습니다.

export async function up(db: Kysely<unknown>): Promise<void> {
  // actorId: 계정을 지워도 기록은 남도록 SET NULL입니다(v1은 강사를 지우면 변경 로그도 함께 지워졌음).
  //          자동 작업(정리 등)이면 NULL입니다.
  // actorName: 기록할 때의 이름. 계정이 사라지거나 이름이 바뀌어도 읽을 수 있게 함께 남깁니다.
  // action: 'class.create'처럼 "대상.동작". 종류는 코드(AuditAction)에서 관리하고 CHECK는 두지 않습니다.
  // classId: 대상 반. 반이 없어져도 기록이 남도록 FK를 걸지 않습니다.
  // details: 동작마다 다른 내용(바뀐 칸의 전후 값, 지정한 강사 등). 학생 개인정보는 넣지 않습니다.
  await sql`
    CREATE TABLE "audit_logs" (
      "id"        text PRIMARY KEY DEFAULT gen_random_uuid()::text,
      "actorId"   text REFERENCES "user" ("id") ON DELETE SET NULL,
      "actorName" text,
      "action"    text NOT NULL,
      "classId"   text,
      "details"   jsonb NOT NULL DEFAULT '{}'::jsonb,
      "createdAt" timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  // 반 하나의 기록을 최근 순으로 볼 때 씁니다.
  await sql`
    CREATE INDEX "audit_logs_classId_createdAt_idx" ON "audit_logs" ("classId", "createdAt" DESC)
  `.execute(db);

  // 전체 기록을 최근 순으로 볼 때 씁니다.
  await sql`
    CREATE INDEX "audit_logs_createdAt_idx" ON "audit_logs" ("createdAt" DESC)
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  // 기록이 함께 사라집니다. 운영 DB에서는 백업 후에만 되돌립니다.
  await sql`DROP TABLE "audit_logs"`.execute(db);
}
