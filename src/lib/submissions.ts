import "server-only";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { removeDir, writeFiles } from "./attachment-store";
import { db } from "./db";
import { readJpegSize } from "./jpeg";
import { logger } from "./logger";
import { THUMB_MAX_BYTES, THUMB_MAX_EDGE } from "./submission-schemas";
import { findSubmitWindow } from "./schedule";
import type { StudentSession } from "./student-session";
import { toKstParts } from "./time";

/**
 * 학생 연습 제출. 학생 세션(getStudentSession)을 확인한 뒤에 부릅니다.
 * 세션의 그 수업이 지금도 열려 있는지, 과제·사진 제한을 여기서 다시 확인합니다(화면을 믿지 않음).
 * 사진 파일을 먼저 쓰고 DB를 한 트랜잭션으로 넣습니다. DB가 실패하면 파일 폴더를 지웁니다.
 */

export type SubmitInput = {
  taskId: string;
  durationSeconds: number;
  memo: string | null;
  /** 사진마다 원본(긴 변 2048px)과 썸네일(긴 변 400px). 휴대폰에서 만들어 보냅니다. */
  photos: { original: Uint8Array; thumb: Uint8Array }[];
};

export type SubmitResult =
  | { status: "submitted"; submissionId: string }
  | { status: "closed" }
  | { status: "task_unavailable" }
  | { status: "no_photo" }
  | { status: "too_many_photos"; max: number }
  | { status: "photo_too_large"; maxMb: number }
  | { status: "photo_invalid" };

/** 세션의 수업이 지금 열려 있는지와 반 설정. 보관된 반이나 다른 수업 시간이면 null */
async function openClass(session: StudentSession, now: Date) {
  const cls = await db()
    .selectFrom("classes")
    .select([
      "archivedAt",
      "preEntryMinutes",
      "gracePeriodMinutes",
      "maxFilesPerSubmission",
      "maxFileSizeMb",
    ])
    .where("id", "=", session.classId)
    .executeTakeFirst();
  if (!cls || cls.archivedAt !== null) return null;
  const slots = await db()
    .selectFrom("class_schedules")
    .select(["weekday", "startMinute", "endMinute"])
    .where("classId", "=", session.classId)
    .execute();
  const window = findSubmitWindow(slots, cls, now);
  // 세션의 수업과 지금 열린 수업이 같아야 합니다(v1은 이전 수업 세션으로 다른 수업에 낼 수 있었음).
  if (!window || window.classStart.getTime() !== session.classStart.getTime()) return null;
  return cls;
}

export async function submitPractice(
  session: StudentSession,
  input: SubmitInput,
  now: Date,
): Promise<SubmitResult> {
  const cls = await openClass(session, now);
  if (!cls) return { status: "closed" };

  // 과제는 이 반 것이고 숨기지 않은 것만(학생 화면에 보이는 과제)
  const task = await db()
    .selectFrom("practice_tasks")
    .select("id")
    .where("id", "=", input.taskId)
    .where("classId", "=", session.classId)
    .where("hiddenAt", "is", null)
    .executeTakeFirst();
  if (!task) return { status: "task_unavailable" };

  // 사진 1장 이상 필수(2026-12-06 결정), 장수·용량은 반 설정
  if (input.photos.length === 0) return { status: "no_photo" };
  if (input.photos.length > cls.maxFilesPerSubmission) {
    return { status: "too_many_photos", max: cls.maxFilesPerSubmission };
  }
  const maxBytes = cls.maxFileSizeMb * 1024 * 1024;
  if (input.photos.some((p) => p.original.byteLength > maxBytes)) {
    return { status: "photo_too_large", maxMb: cls.maxFileSizeMb };
  }
  const sizes = input.photos.map((p) => readJpegSize(p.original));
  if (sizes.some((s) => s === null)) return { status: "photo_invalid" };
  // 썸네일도 JPEG이고 정말 작은지 봅니다(원본을 썸네일 자리에 넣어 목록을 무겁게 만들지 못하게).
  const thumbOk = input.photos.every((p) => {
    const size = readJpegSize(p.thumb);
    return (
      size !== null &&
      p.thumb.byteLength <= THUMB_MAX_BYTES &&
      Math.max(size.width, size.height) <= THUMB_MAX_EDGE
    );
  });
  if (!thumbOk) return { status: "photo_invalid" };

  const submissionId = randomUUID();
  // 폴더는 제출한 연·월(KST) 아래에 둡니다. 1년에 한 번 정리할 때 연·월 단위로 지우기 쉽습니다.
  const kst = toKstParts(now);
  const dir = path.posix.join(String(kst.year), String(kst.month).padStart(2, "0"), submissionId);
  const photos = input.photos.map((photo, index) => {
    const id = randomUUID();
    return {
      id,
      bytes: photo.original,
      thumb: photo.thumb,
      storagePath: path.posix.join(dir, `${id}.jpg`),
      thumbPath: path.posix.join(dir, `${id}.thumb.jpg`),
      position: index + 1,
      size: sizes[index]!,
    };
  });

  await writeFiles(
    dir,
    photos.flatMap((p) => [
      { name: path.posix.basename(p.storagePath), bytes: p.bytes },
      { name: path.posix.basename(p.thumbPath), bytes: p.thumb },
    ]),
  );
  try {
    await db()
      .transaction()
      .execute(async (trx) => {
        await trx
          .insertInto("submissions")
          .values({
            id: submissionId,
            classId: session.classId,
            studentId: session.studentId,
            taskId: task.id,
            classStart: session.classStart,
            durationSeconds: input.durationSeconds,
            memo: input.memo,
            submittedAt: now,
          })
          .execute();
        await trx
          .insertInto("submission_photos")
          .values(
            photos.map((p) => ({
              id: p.id,
              submissionId,
              position: p.position,
              storagePath: p.storagePath,
              thumbPath: p.thumbPath,
              byteSize: p.bytes.byteLength,
              width: p.size.width,
              height: p.size.height,
            })),
          )
          .execute();
      });
  } catch (error) {
    await removeDir(dir).catch((cleanupError) =>
      logger.error({ err: cleanupError, submissionId }, "실패한 제출의 사진 폴더를 지우지 못했습니다."),
    );
    throw error;
  }
  return { status: "submitted", submissionId };
}

export type MySubmission = {
  id: string;
  taskName: string;
  durationSeconds: number;
  memo: string | null;
  submittedAt: Date;
  photoIds: string[];
};

function mySubmissionsQuery() {
  return db()
    .selectFrom("submissions")
    .innerJoin("practice_tasks", "practice_tasks.id", "submissions.taskId")
    .select((eb) => [
      "submissions.id",
      "practice_tasks.name as taskName",
      "submissions.durationSeconds",
      "submissions.memo",
      "submissions.submittedAt",
      eb
        .selectFrom("submission_photos")
        .select((e) => e.fn.agg<string[]>("array_agg", ["submission_photos.id"]).orderBy("submission_photos.position").as("ids"))
        .whereRef("submission_photos.submissionId", "=", "submissions.id")
        .as("photoIds"),
    ]);
}

/** 이번 수업에 이 학생이 낸 제출(최근 순). 학생 본인 화면용 */
export async function listMySubmissions(session: StudentSession): Promise<MySubmission[]> {
  return mySubmissionsQuery()
    .where("submissions.classId", "=", session.classId)
    .where("submissions.studentId", "=", session.studentId)
    .where("submissions.classStart", "=", session.classStart)
    .orderBy("submissions.submittedAt", "desc")
    .execute()
    .then((rows) => rows.map((r) => ({ ...r, photoIds: r.photoIds ?? [] })));
}

/** 지난 기록을 한 번에 가져오는 개수 */
export const PAST_SUBMISSIONS_PAGE = 30;

/**
 * 이 반에서 이 학생이 지난 수업에 낸 제출(최근 순, 2026-12-08 사용자 결정). 이번 수업 이전(수업 시작이 더 앞)만이고,
 * 세션의 반·학생으로만 조회합니다. before가 있으면 그 제출 시각보다 앞의 것만 가져옵니다(더 보기).
 * 연간 정리로 메모·사진이 지워진 기록은 시간만 남아 있습니다.
 */
export async function listMyPastSubmissions(
  session: StudentSession,
  before: Date | null,
): Promise<{ rows: MySubmission[]; hasMore: boolean }> {
  const rows = await mySubmissionsQuery()
    .where("submissions.classId", "=", session.classId)
    .where("submissions.studentId", "=", session.studentId)
    .where("submissions.classStart", "<", session.classStart)
    .$if(before !== null, (qb) => qb.where("submissions.submittedAt", "<", before!))
    .orderBy("submissions.submittedAt", "desc")
    .limit(PAST_SUBMISSIONS_PAGE + 1)
    .execute();
  const hasMore = rows.length > PAST_SUBMISSIONS_PAGE;
  return {
    rows: rows.slice(0, PAST_SUBMISSIONS_PAGE).map((r) => ({ ...r, photoIds: r.photoIds ?? [] })),
    hasMore,
  };
}

/**
 * 학생 본인이 이번 수업의 제출을 지웁니다(그 수업 제출 마감 전까지만, 2026-12-06 결정).
 * DB를 먼저 지우고 사진 폴더를 지웁니다. 폴더 삭제가 실패하면 로그만 남깁니다(기록은 이미 없음).
 */
export async function deleteMySubmission(
  session: StudentSession,
  submissionId: string,
  now: Date,
): Promise<"deleted" | "closed" | "missing"> {
  if (!(await openClass(session, now))) return "closed";

  const photo = await db()
    .transaction()
    .execute(async (trx) => {
      const target = await trx
        .selectFrom("submissions")
        .select("id")
        .where("id", "=", submissionId)
        .where("classId", "=", session.classId)
        .where("studentId", "=", session.studentId)
        .where("classStart", "=", session.classStart)
        .forUpdate()
        .executeTakeFirst();
      if (!target) return undefined;
      const first = await trx
        .selectFrom("submission_photos")
        .select("storagePath")
        .where("submissionId", "=", submissionId)
        .executeTakeFirst();
      await trx.deleteFrom("submissions").where("id", "=", submissionId).execute();
      return { storagePath: first?.storagePath ?? null };
    });
  if (!photo) return "missing";

  if (photo.storagePath) {
    await removeDir(path.posix.dirname(photo.storagePath)).catch((error) =>
      logger.error({ err: error, submissionId }, "지운 제출의 사진 폴더를 지우지 못했습니다."),
    );
  }
  return "deleted";
}

/** 학생 제출 폼에 보여 줄 과제(정한 순서)와 사진 제한 */
export async function getSubmitOptions(classId: string) {
  const [tasks, cls] = await Promise.all([
    db()
      .selectFrom("practice_tasks")
      .select(["id", "name"])
      .where("classId", "=", classId)
      .where("hiddenAt", "is", null)
      .orderBy("sortOrder")
      .orderBy("id")
      .execute(),
    db()
      .selectFrom("classes")
      .select(["maxFilesPerSubmission", "maxFileSizeMb"])
      .where("id", "=", classId)
      .executeTakeFirstOrThrow(),
  ]);
  return { tasks, maxFiles: cls.maxFilesPerSubmission, maxFileSizeMb: cls.maxFileSizeMb };
}
