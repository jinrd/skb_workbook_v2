"use server";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exitClass } from "@/lib/attendance";
import { logger } from "@/lib/logger";
import { durationSchema, memoSchema } from "@/lib/submission-schemas";
import { deleteMySubmission, listMyPastSubmissions, submitPractice, type MySubmission } from "@/lib/submissions";
import { endStudentSession, getStudentSession } from "@/lib/student-session";

/**
 * 학생 화면의 Server Action. 누구나 직접 부를 수 있으므로 먼저 학생 세션을 확인하고,
 * 반·수업·과제·사진 제한은 lib가 다시 확인합니다. 로그에는 학생 이름·메모를 남기지 않습니다.
 */

/**
 * 이번 수업에서 퇴실합니다(2026-12-08). 퇴실 시각을 남기고 그 학생의 이 수업 세션을 모든 기기에서 끝냅니다.
 * 같은 수업 시간 안에 반 QR로 다시 들어오면 퇴실 기록이 지워집니다(student-entry.ts).
 */
export async function exitAction(): Promise<void> {
  const session = await getStudentSession();
  if (session) {
    const result = await exitClass(session, new Date());
    if (result === "exited") {
      logger.info({ studentId: session.studentId, classId: session.classId }, "학생이 퇴실했습니다.");
    }
  }
  // 이 기기의 쿠키를 지웁니다(다른 기기 세션은 exitClass가 이미 끝냄).
  await endStudentSession();
  redirect(session ? "/student?exited=1" : "/student");
}

const SESSION_ENDED = "입장 시간이 끝났습니다. 다음 수업 때 반 QR로 다시 입장하세요.";
const idSchema = z.string().min(1).max(64);

export type SubmitState = {
  fieldErrors: Partial<Record<"taskId" | "duration" | "memo" | "photos", string[]>>;
  error?: string;
  /** 성공할 때마다 바뀌는 값. 화면이 이것을 보고 칸을 비웁니다. */
  doneAt?: number;
};

export async function submitAction(_prev: SubmitState, formData: FormData): Promise<SubmitState> {
  const session = await getStudentSession();
  if (!session) return { fieldErrors: {}, error: SESSION_ENDED };

  const fieldErrors: SubmitState["fieldErrors"] = {};
  const taskId = idSchema.safeParse(formData.get("taskId"));
  if (!taskId.success) fieldErrors.taskId = ["연습한 과제를 고르세요."];
  const duration = durationSchema.safeParse({
    hours: String(formData.get("hours") ?? ""),
    minutes: String(formData.get("minutes") ?? ""),
    seconds: String(formData.get("seconds") ?? ""),
  });
  if (!duration.success) fieldErrors.duration = [duration.error.issues[0].message];
  const memo = memoSchema.safeParse(String(formData.get("memo") ?? ""));
  if (!memo.success) fieldErrors.memo = [memo.error.issues[0].message];
  const files = formData.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  const thumbs = formData.getAll("thumbs").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) fieldErrors.photos = ["사진을 1장 이상 넣으세요."];
  // 사진과 썸네일은 같은 순서로 한 쌍씩 옵니다. 개수가 다르면 화면을 거치지 않은 요청입니다.
  else if (thumbs.length !== files.length) fieldErrors.photos = ["사진을 읽을 수 없습니다. 다시 골라 주세요."];
  if (!taskId.success || !duration.success || !memo.success || fieldErrors.photos) {
    return { fieldErrors };
  }

  const bytes = async (f: File) => new Uint8Array(await f.arrayBuffer());
  const photos = await Promise.all(
    files.map(async (f, i) => ({ original: await bytes(f), thumb: await bytes(thumbs[i]!) })),
  );
  const result = await submitPractice(
    session,
    { taskId: taskId.data, durationSeconds: duration.data, memo: memo.data, photos },
    new Date(),
  );
  switch (result.status) {
    case "closed":
      return { fieldErrors: {}, error: SESSION_ENDED };
    case "task_unavailable":
      return { fieldErrors: { taskId: ["고를 수 없는 과제입니다. 화면을 새로 고치세요."] } };
    case "no_photo":
      return { fieldErrors: { photos: ["사진을 1장 이상 넣으세요."] } };
    case "too_many_photos":
      return { fieldErrors: { photos: [`사진은 ${result.max}장까지 넣을 수 있습니다.`] } };
    case "photo_too_large":
      return { fieldErrors: { photos: [`사진 1장은 ${result.maxMb}MB까지입니다.`] } };
    case "photo_invalid":
      return { fieldErrors: { photos: ["사진을 읽을 수 없습니다. 다시 골라 주세요."] } };
    case "submitted":
      logger.info(
        { studentId: session.studentId, classId: session.classId, submissionId: result.submissionId },
        "연습을 제출했습니다.",
      );
      refresh();
      return { fieldErrors: {}, doneAt: Date.now() };
  }
}

/** 이번 수업에 낸 내 제출을 지웁니다(제출 마감 전까지만). */
export async function deleteSubmissionAction(submissionId: string): Promise<{ error?: string }> {
  const session = await getStudentSession();
  if (!session) return { error: SESSION_ENDED };
  if (!idSchema.safeParse(submissionId).success) return { error: "지울 수 없는 기록입니다." };

  const result = await deleteMySubmission(session, submissionId, new Date());
  if (result === "closed") return { error: SESSION_ENDED };
  if (result === "deleted") {
    logger.info({ studentId: session.studentId, submissionId }, "학생이 제출을 지웠습니다.");
  }
  refresh();
  return {};
}

/**
 * 지난 기록 더 보기(2026-12-08). before는 지금 보이는 가장 오래된 제출의 시각(ISO)입니다.
 * 세션의 반·학생으로만 조회하고, 값은 읽기만 합니다.
 */
export async function loadPastSubmissionsAction(
  before: string | null,
): Promise<{ error?: string; rows?: MySubmission[]; hasMore?: boolean }> {
  const session = await getStudentSession();
  if (!session) return { error: SESSION_ENDED };
  const parsed = z.iso.datetime({ offset: true }).nullable().safeParse(before);
  if (!parsed.success) return { error: "기록을 불러올 수 없습니다." };
  return listMyPastSubmissions(session, parsed.data ? new Date(parsed.data) : null);
}
