import "server-only";
import type { StaffSession } from "./authz";
import { db } from "./db";
import type { StudentRecordFilter } from "./student-record-filters";

/**
 * 학생 상세(2026-12-08). 관리자는 모든 반, 강사는 담당 반에서 낸 기록만 봅니다(사용자 결정).
 * 강사가 학생을 열 수 있는 것도 담당 반에 등록됐거나 등록됐던(뺀) 학생뿐입니다.
 * 사진 경로(/api/photos)의 "그 반을 볼 수 있을 때" 규칙과 같은 범위이고, 다음 세션의 PDF도 이 범위를 씁니다.
 */

export type ScopeClass = {
  id: string;
  name: string;
  archivedAt: Date | null;
  /** 지금 이 반에서 빠졌으면 뺀 시각 */
  removedAt: Date | null;
  tasks: { id: string; name: string; hidden: boolean }[];
};

export type StudentScope = {
  student: { id: string; name: string };
  /** 볼 수 있는 반(이름순). 화면의 반 고르기와 조회 범위 */
  classes: ScopeClass[];
};

/**
 * 이 사용자가 볼 수 있는 학생과 반. 학생이 없거나 강사에게 보이는 반이 하나도 없으면 null(404).
 * 관리자는 등록된 반이 없는 학생도 봅니다.
 */
export async function getStudentScope(session: StaffSession, studentId: string): Promise<StudentScope | null> {
  const student = await db()
    .selectFrom("students")
    .select(["id", "name"])
    .where("id", "=", studentId)
    .executeTakeFirst();
  if (!student) return null;

  const classes = await db()
    .selectFrom("class_students as cs")
    .innerJoin("classes", "classes.id", "cs.classId")
    .select(["classes.id", "classes.name", "classes.archivedAt", "cs.removedAt"])
    .where("cs.studentId", "=", studentId)
    .$if(session.role !== "admin", (qb) =>
      qb.where((eb) =>
        eb.exists(
          eb
            .selectFrom("class_teachers")
            .select("class_teachers.classId")
            .whereRef("class_teachers.classId", "=", "cs.classId")
            .where("class_teachers.userId", "=", session.userId),
        ),
      ),
    )
    .orderBy("classes.name")
    .execute();
  if (session.role !== "admin" && classes.length === 0) return null;

  const tasks =
    classes.length === 0
      ? []
      : await db()
          .selectFrom("practice_tasks")
          .select(["id", "classId", "name", "hiddenAt"])
          .where(
            "classId",
            "in",
            classes.map((c) => c.id),
          )
          .orderBy("sortOrder")
          .orderBy("id")
          .execute();

  return {
    student,
    classes: classes.map((c) => ({
      ...c,
      tasks: tasks
        .filter((t) => t.classId === c.id)
        .map((t) => ({ id: t.id, name: t.name, hidden: t.hiddenAt !== null })),
    })),
  };
}

export type StudentSubmission = {
  id: string;
  submittedAt: Date;
  classId: string;
  className: string;
  taskId: string;
  taskName: string;
  taskSortOrder: number;
  durationSeconds: number;
  memo: string | null;
  photoIds: string[];
};

/**
 * 필터에 맞는 제출(제출 일시 순). 반은 필터의 반, 없으면 scope의 모든 반입니다.
 * 부르기 전에 getStudentScope로 범위를 얻고 parseStudentRecordFilter로 필터를 그 범위 안으로 맞춥니다.
 */
export async function listStudentSubmissions(
  scope: StudentScope,
  filter: StudentRecordFilter,
): Promise<StudentSubmission[]> {
  const classIds = filter.classId ? [filter.classId] : scope.classes.map((c) => c.id);
  if (classIds.length === 0) return [];
  return db()
    .selectFrom("submissions")
    .innerJoin("classes", "classes.id", "submissions.classId")
    .innerJoin("practice_tasks", "practice_tasks.id", "submissions.taskId")
    .select((eb) => [
      "submissions.id",
      "submissions.submittedAt",
      "submissions.classId",
      "classes.name as className",
      "submissions.taskId",
      "practice_tasks.name as taskName",
      "practice_tasks.sortOrder as taskSortOrder",
      "submissions.durationSeconds",
      "submissions.memo",
      eb.fn
        .coalesce(
          eb
            .selectFrom("submission_photos")
            .select((e) =>
              e.fn.agg<string[]>("array_agg", ["submission_photos.id"]).orderBy("submission_photos.position").as("ids"),
            )
            .whereRef("submission_photos.submissionId", "=", "submissions.id"),
          eb.val<string[]>([]),
        )
        .as("photoIds"),
    ])
    .where("submissions.studentId", "=", scope.student.id)
    .where("submissions.classId", "in", classIds)
    .$if(filter.taskId !== null, (qb) => qb.where("submissions.taskId", "=", filter.taskId!))
    .where("submissions.submittedAt", ">=", filter.month.start)
    .where("submissions.submittedAt", "<", filter.month.end)
    .orderBy("submissions.submittedAt")
    .orderBy("submissions.id")
    .execute();
}

/**
 * 완성 시간 추이용 제출(2026-12-08). 반·과제는 listStudentSubmissions와 같은 필터를 따르고, 기간만 따로 받습니다.
 * 메모·사진은 읽지 않습니다(연간 정리 뒤에도 남는 값만 씀, data-safety.md).
 */
export async function listStudentDurations(
  scope: StudentScope,
  filter: Pick<StudentRecordFilter, "classId" | "taskId">,
  range: { start: Date; end: Date },
) {
  const classIds = filter.classId ? [filter.classId] : scope.classes.map((c) => c.id);
  if (classIds.length === 0) return [];
  return db()
    .selectFrom("submissions")
    .innerJoin("classes", "classes.id", "submissions.classId")
    .innerJoin("practice_tasks", "practice_tasks.id", "submissions.taskId")
    .select([
      "submissions.id",
      "submissions.submittedAt",
      "submissions.taskId",
      "practice_tasks.name as taskName",
      "practice_tasks.sortOrder as taskSortOrder",
      "classes.name as className",
      "submissions.durationSeconds",
    ])
    .where("submissions.studentId", "=", scope.student.id)
    .where("submissions.classId", "in", classIds)
    .$if(filter.taskId !== null, (qb) => qb.where("submissions.taskId", "=", filter.taskId!))
    .where("submissions.submittedAt", ">=", range.start)
    .where("submissions.submittedAt", "<", range.end)
    .orderBy("submissions.submittedAt")
    .orderBy("submissions.id")
    .execute();
}

/** PDF에 넣을 사진 파일 정보(제출 순서·사진 순서 유지는 부르는 쪽). 썸네일이 없으면 원본 경로를 씁니다. */
export async function listPhotoFiles(photoIds: string[]) {
  if (photoIds.length === 0) return new Map<string, { path: string; width: number; height: number }>();
  const rows = await db()
    .selectFrom("submission_photos")
    .select(["id", "thumbPath", "storagePath", "width", "height"])
    .where("id", "in", photoIds)
    .execute();
  return new Map(rows.map((r) => [r.id, { path: r.thumbPath ?? r.storagePath, width: r.width, height: r.height }]));
}
