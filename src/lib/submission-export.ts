import "server-only";
import { db } from "./db";
import type { ExportRow } from "./excel/submission-workbook";

/**
 * 내보내기용 제출 행. classId가 null이면 모든 반(연간 백업 배치, 관리자 전체 내보내기).
 * 부르기 전에 권한을 확인합니다(그 반: canAccessClass).
 */
export async function listExportRows(
  classId: string | null,
  range: { start: Date; end: Date },
): Promise<ExportRow[]> {
  let query = db()
    .selectFrom("submissions")
    .innerJoin("classes", "classes.id", "submissions.classId")
    .innerJoin("students", "students.id", "submissions.studentId")
    .innerJoin("practice_tasks", "practice_tasks.id", "submissions.taskId")
    .leftJoin("class_students as cs", (join) =>
      join.onRef("cs.classId", "=", "submissions.classId").onRef("cs.studentId", "=", "submissions.studentId"),
    )
    .select((eb) => [
      "submissions.submittedAt",
      "submissions.durationSeconds",
      "submissions.memo",
      "submissions.studentId",
      "students.name as studentName",
      "submissions.taskId",
      "practice_tasks.name as taskName",
      "practice_tasks.sortOrder as taskSortOrder",
      "classes.name as className",
      "cs.removedAt",
      eb
        .selectFrom("submission_photos")
        .select((e) => e.fn.countAll<string>().as("c"))
        .whereRef("submission_photos.submissionId", "=", "submissions.id")
        .as("photoCount"),
    ])
    .where("submissions.submittedAt", ">=", range.start)
    .where("submissions.submittedAt", "<", range.end)
    .orderBy("submissions.submittedAt");
  if (classId !== null) query = query.where("submissions.classId", "=", classId);

  const rows = await query.execute();
  return rows.map((r) => ({
    submittedAt: r.submittedAt,
    durationSeconds: r.durationSeconds,
    memo: r.memo,
    studentId: r.studentId,
    studentName: r.studentName,
    taskId: r.taskId,
    taskName: r.taskName,
    taskSortOrder: r.taskSortOrder,
    className: r.className,
    removed: r.removedAt !== null && r.removedAt !== undefined,
    photoCount: Number(r.photoCount ?? 0),
  }));
}
