import "server-only";
import { db } from "./db";
import type { RecordRange } from "./record-filters";
import type { StudentSession } from "./student-session";

/**
 * 출석(퇴실·자동 퇴실·조회, 2026-12-08). 규칙은 attendance-rules.ts에 있습니다.
 * 입실은 student-entry.ts의 enterClass가 남깁니다(다시 입장하면 퇴실 기록을 지움).
 */

export type ExitResult = "exited" | "closed";

/**
 * 학생이 이번 수업에서 퇴실합니다. 퇴실 시각을 남기고, 그 학생의 이 수업 세션을 모든 기기에서 끝냅니다
 * (퇴실은 기기가 아니라 사람의 기록, 2026-12-08 사용자 결정). 퇴실과 세션 종료는 한 트랜잭션입니다.
 * 이미 퇴실한 기록이면 시각을 바꾸지 않습니다. 마감이 지났으면 closed(자동 퇴실이 맡음).
 */
export async function exitClass(
  session: Pick<StudentSession, "studentId" | "classId" | "classStart">,
  now: Date,
): Promise<ExitResult> {
  return db()
    .transaction()
    .execute(async (trx) => {
      const row = await trx
        .selectFrom("attendances")
        .select(["id", "closesAt", "exitAt"])
        .where("classId", "=", session.classId)
        .where("studentId", "=", session.studentId)
        .where("classStart", "=", session.classStart)
        .forUpdate()
        .executeTakeFirst();
      if (!row || now >= row.closesAt) return "closed";

      if (!row.exitAt) {
        await trx
          .updateTable("attendances")
          .set({ exitAt: now, exitSource: "manual" })
          .where("id", "=", row.id)
          .execute();
      }
      await trx
        .updateTable("student_sessions")
        .set({ revokedAt: now })
        .where("studentId", "=", session.studentId)
        .where("classId", "=", session.classId)
        .where("classStart", "=", session.classStart)
        .where("revokedAt", "is", null)
        .execute();
      return "exited";
    });
}

/**
 * 제출 마감이 지났는데 퇴실하지 않은 출석을 마감 시각에 자동 퇴실로 적습니다. 몇 번 불러도 결과가 같습니다.
 * 매일 밤 10시(KST) 예약 작업이 부릅니다(src/lib/jobs.ts). 처리한 행 수를 돌려줍니다.
 */
export async function closeEndedAttendances(now: Date): Promise<number> {
  const result = await db()
    .updateTable("attendances")
    .set((eb) => ({ exitAt: eb.ref("closesAt"), exitSource: "auto" }))
    .where("exitAt", "is", null)
    .where("closesAt", "<=", now)
    .executeTakeFirst();
  return Number(result.numUpdatedRows);
}

export type AttendanceRow = {
  id: string;
  studentId: string;
  studentName: string;
  /** 지금 이 반에서 빠진 학생이면 뺀 시각 */
  removedAt: Date | null;
  classStart: Date;
  classEnd: Date;
  closesAt: Date;
  entryAt: Date;
  exitAt: Date | null;
  exitSource: string | null;
};

/** 반의 출석(수업 시작이 기간 안). 수업 시작 늦은 순, 같은 수업은 입실 순. 권한 확인은 부르는 쪽에서 합니다. */
export async function listClassAttendance(
  classId: string,
  range: Pick<RecordRange, "start" | "end">,
): Promise<AttendanceRow[]> {
  return db()
    .selectFrom("attendances as a")
    .innerJoin("students", "students.id", "a.studentId")
    .leftJoin("class_students as cs", (join) =>
      join.onRef("cs.classId", "=", "a.classId").onRef("cs.studentId", "=", "a.studentId"),
    )
    .select([
      "a.id",
      "a.studentId",
      "students.name as studentName",
      "cs.removedAt",
      "a.classStart",
      "a.classEnd",
      "a.closesAt",
      "a.entryAt",
      "a.exitAt",
      "a.exitSource",
    ])
    .where("a.classId", "=", classId)
    .where("a.classStart", ">=", range.start)
    .where("a.classStart", "<", range.end)
    .orderBy("a.classStart", "desc")
    .orderBy("a.entryAt", "asc")
    .orderBy("students.name", "asc")
    .execute();
}

/**
 * 모든 반의 출석(수업 시작이 기간 안, 보관된 반 포함). 월간 정리 배치의 백업과 관리자 전체 반 Excel이 씁니다.
 * 권한 확인이 없으니 부르는 쪽에서 관리자인지 확인합니다(`resolveExportScope`).
 */
export async function listAllAttendanceForBackup(range: { start: Date; end: Date }) {
  return db()
    .selectFrom("attendances as a")
    .innerJoin("students", "students.id", "a.studentId")
    .innerJoin("classes", "classes.id", "a.classId")
    .select([
      "a.studentId",
      "students.name as studentName",
      "classes.name as className",
      "a.classStart",
      "a.closesAt",
      "a.entryAt",
      "a.exitAt",
      "a.exitSource",
    ])
    .where("a.classStart", ">=", range.start)
    .where("a.classStart", "<", range.end)
    .execute();
}
