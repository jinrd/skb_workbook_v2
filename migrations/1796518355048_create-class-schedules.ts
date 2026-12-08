import { sql, type Kysely } from "kysely";

// 반 정규 시간표(2026-12-06). 한 줄 = 요일 + 시작·종료 시각(KST 기준 하루 중 분).
// 휴강·보강 예외는 만들지 않습니다(2026-12-06 사용자 결정).
// 시간표는 학생이 제출할 수 있는 시간(시작 − 입장 허용 ~ 종료 + 제출 유예)을 정하는 데만 씁니다.

export async function up(db: Kysely<unknown>): Promise<void> {
  // weekday: 0(일)~6(토). v1 class_schedules.dayOfWeek와 같은 값입니다.
  // startMinute·endMinute: 00:00부터 센 분(19:00 = 1140). v1의 "HH:mm" 문자열에서 바로 바꿀 수 있습니다.
  // 자정을 넘는 수업은 받지 않습니다(시작 < 종료). 종료 1440(24:00)까지 허용합니다.
  // 같은 요일 시간대가 겹치는지는 앱이 반 행을 잠근 트랜잭션 안에서 확인합니다.
  // 반은 지우지 않고 보관하지만, 혹시 지우면 시간표도 함께 지웁니다(기록이 아니라 설정이므로).
  await sql`
    CREATE TABLE "class_schedules" (
      "id"          text PRIMARY KEY DEFAULT gen_random_uuid()::text,
      "classId"     text NOT NULL REFERENCES "classes" ("id") ON DELETE CASCADE,
      "weekday"     smallint NOT NULL,
      "startMinute" smallint NOT NULL,
      "endMinute"   smallint NOT NULL,
      "createdAt"   timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "class_schedules_weekday_check" CHECK ("weekday" BETWEEN 0 AND 6),
      CONSTRAINT "class_schedules_time_check"
        CHECK ("startMinute" >= 0 AND "endMinute" <= 1440 AND "startMinute" < "endMinute")
    )
  `.execute(db);

  // 반 하나의 시간표를 요일·시각 순으로 읽을 때 씁니다.
  await sql`
    CREATE INDEX "class_schedules_classId_weekday_idx"
      ON "class_schedules" ("classId", "weekday", "startMinute")
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE "class_schedules"`.execute(db);
}
