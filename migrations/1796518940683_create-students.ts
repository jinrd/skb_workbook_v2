import { sql, type Kysely } from "kysely";

// 학생과 반 명단(2026-12-06). v1 students·enrollments와 같은 구조라 옮겨 쓸 수 있습니다.
// - 한 학생이 여러 반에 등록됩니다(사용자 결정). PIN도 학생마다 하나입니다.
// - 학생은 지우지 않습니다. 반에서 뺄 때는 removedAt만 채웁니다(출석 1년 보관, data-safety.md).
// - 같은 반에서 이름이 겹치지 않게 하는 규칙은 앱이 반 행을 잠근 트랜잭션 안에서 확인합니다
//   (이름이 students에 있어 테이블 하나의 UNIQUE로는 걸 수 없음).

export async function up(db: Kysely<unknown>): Promise<void> {
  // pinHash: 숫자 4자리 PIN의 argon2 해시(PHC 문자열). 원본은 저장하지 않습니다(permissions.md).
  //          v1 pinHash(argon2)를 그대로 옮겨도 검증됩니다.
  // 개인정보는 이름뿐입니다. 전화번호 등은 두지 않습니다.
  await sql`
    CREATE TABLE "students" (
      "id"        text PRIMARY KEY DEFAULT gen_random_uuid()::text,
      "name"      text NOT NULL,
      "pinHash"   text NOT NULL,
      "createdAt" timestamptz NOT NULL DEFAULT now(),
      "updatedAt" timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "students_name_check" CHECK (length(btrim("name")) BETWEEN 1 AND 30)
    )
  `.execute(db);

  // 반 명단. removedAt이 NULL이면 지금 등록된 학생입니다. 다시 넣으면 removedAt을 비웁니다.
  // studentId는 RESTRICT: 학생을 지우지 않는 규칙을 DB에서도 지킵니다(v1은 CASCADE로 기록까지 지워졌음).
  await sql`
    CREATE TABLE "class_students" (
      "classId"    text NOT NULL REFERENCES "classes" ("id") ON DELETE CASCADE,
      "studentId"  text NOT NULL REFERENCES "students" ("id") ON DELETE RESTRICT,
      "enrolledAt" timestamptz NOT NULL DEFAULT now(),
      "removedAt"  timestamptz,
      PRIMARY KEY ("classId", "studentId")
    )
  `.execute(db);

  // 학생 한 명이 등록된 반을 찾을 때(강사 범위 확인, 다른 반 학생 불러오기) 씁니다.
  await sql`
    CREATE INDEX "class_students_studentId_idx" ON "class_students" ("studentId")
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE "class_students"`.execute(db);
  await sql`DROP TABLE "students"`.execute(db);
}
