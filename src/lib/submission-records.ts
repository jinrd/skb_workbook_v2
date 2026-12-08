import "server-only";
import { db } from "./db";
import type { RecordRange } from "./record-filters";

/**
 * 강사·관리자가 보는 반의 제출 기록. 부르기 전에 requireClassAccess로 그 반 권한을 확인합니다.
 * 기간은 제출 시각(submittedAt) 기준 KST 날짜입니다(record-filters.ts).
 */

export type RecordSubmission = {
  id: string;
  taskId: string;
  taskName: string;
  durationSeconds: number;
  memo: string | null;
  submittedAt: Date;
  photoIds: string[];
};

export type StudentRecords = {
  studentId: string;
  studentName: string;
  /** 지금 이 반에서 빠진 학생이면 빠진 시각(기록은 그대로 보여 줌) */
  removedAt: Date | null;
  submissions: RecordSubmission[];
};

/** 기간 안의 제출을 학생별로 묶어 돌려줍니다. 학생은 이름순, 제출은 최근 순 */
export async function listClassRecords(classId: string, range: RecordRange): Promise<StudentRecords[]> {
  const rows = await db()
    .selectFrom("submissions")
    .innerJoin("students", "students.id", "submissions.studentId")
    .innerJoin("practice_tasks", "practice_tasks.id", "submissions.taskId")
    .leftJoin("class_students as cs", (join) =>
      join.onRef("cs.classId", "=", "submissions.classId").onRef("cs.studentId", "=", "submissions.studentId"),
    )
    .select((eb) => [
      "submissions.id",
      "submissions.studentId",
      "students.name as studentName",
      "cs.removedAt",
      "submissions.taskId",
      "practice_tasks.name as taskName",
      "submissions.durationSeconds",
      "submissions.memo",
      "submissions.submittedAt",
      eb
        .selectFrom("submission_photos")
        .select((e) =>
          e.fn.agg<string[]>("array_agg", ["submission_photos.id"]).orderBy("submission_photos.position").as("ids"),
        )
        .whereRef("submission_photos.submissionId", "=", "submissions.id")
        .as("photoIds"),
    ])
    .where("submissions.classId", "=", classId)
    .where("submissions.submittedAt", ">=", range.start)
    .where("submissions.submittedAt", "<", range.end)
    .orderBy("students.name")
    .orderBy("submissions.studentId")
    .orderBy("submissions.submittedAt", "desc")
    .execute();

  const groups: StudentRecords[] = [];
  for (const row of rows) {
    let group = groups.at(-1);
    if (!group || group.studentId !== row.studentId) {
      group = {
        studentId: row.studentId,
        studentName: row.studentName,
        removedAt: row.removedAt ?? null,
        submissions: [],
      };
      groups.push(group);
    }
    group.submissions.push({
      id: row.id,
      taskId: row.taskId,
      taskName: row.taskName,
      durationSeconds: row.durationSeconds,
      memo: row.memo,
      submittedAt: row.submittedAt,
      photoIds: row.photoIds ?? [],
    });
  }
  return groups;
}

/** 사진 내려주기 전 권한 확인에 쓰는 정보. 없으면 null */
export async function getPhotoForAccess(photoId: string) {
  return db()
    .selectFrom("submission_photos")
    .innerJoin("submissions", "submissions.id", "submission_photos.submissionId")
    .innerJoin("students", "students.id", "submissions.studentId")
    .innerJoin("practice_tasks", "practice_tasks.id", "submissions.taskId")
    .select([
      "submission_photos.storagePath",
      "submission_photos.thumbPath",
      "submission_photos.position",
      "submissions.classId",
      "submissions.studentId",
      "submissions.submittedAt",
      "students.name as studentName",
      "practice_tasks.name as taskName",
    ])
    .where("submission_photos.id", "=", photoId)
    .executeTakeFirst();
}

export type ClassDuration = {
  id: string;
  studentId: string;
  studentName: string;
  removed: boolean;
  submittedAt: Date;
  durationSeconds: number;
};

/**
 * 반 분석용: 한 과제의 기간 안 제출(학생·제출 일시 순). 메모·사진은 읽지 않습니다(연간 정리 뒤에도 남는 값만).
 * 반에서 뺀 학생의 기록도 포함합니다. 부르기 전에 requireClassAccess로 반 권한을 확인하고, taskId는 이 반 과제여야 합니다.
 */
export async function listClassDurations(
  classId: string,
  taskId: string,
  range: { start: Date; end: Date },
): Promise<ClassDuration[]> {
  const rows = await db()
    .selectFrom("submissions")
    .innerJoin("students", "students.id", "submissions.studentId")
    .leftJoin("class_students as cs", (join) =>
      join.onRef("cs.classId", "=", "submissions.classId").onRef("cs.studentId", "=", "submissions.studentId"),
    )
    .select([
      "submissions.id",
      "submissions.studentId",
      "students.name as studentName",
      "cs.removedAt",
      "submissions.submittedAt",
      "submissions.durationSeconds",
    ])
    .where("submissions.classId", "=", classId)
    .where("submissions.taskId", "=", taskId)
    .where("submissions.submittedAt", ">=", range.start)
    .where("submissions.submittedAt", "<", range.end)
    .orderBy("students.name")
    .orderBy("submissions.studentId")
    .orderBy("submissions.submittedAt")
    .orderBy("submissions.id")
    .execute();
  return rows.map(({ removedAt, ...r }) => ({ ...r, removed: removedAt !== null }));
}
