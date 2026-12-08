"use server";
import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireClassAccess } from "@/lib/authz";
import { logger } from "@/lib/logger";
import { newStudentSchema, pinSchema } from "@/lib/student-schemas";
import {
  addNewStudent,
  enrollExistingStudent,
  removeFromClass,
  resetStudentPin,
} from "@/lib/students";

/**
 * 반 명단 작업. 관리자와 그 반 담당 강사가 합니다(2026-12-06 결정).
 * classId·studentId는 bind로 받지만 누구나 다른 값으로 직접 호출할 수 있으므로,
 * requireClassAccess로 반 접근을 확인하고 학생이 이 반·범위에 있는지는 lib 함수가 트랜잭션 안에서 다시 봅니다.
 * 로그에는 학생 이름을 남기지 않습니다(id만).
 */

const idSchema = z.string().min(1).max(64);
const ARCHIVED = "보관된 반은 명단을 바꿀 수 없습니다.";
const NAME_TAKEN =
  "이 반에 같은 이름의 학생이 있습니다. '김민지B'처럼 구분해 입력하세요.";

function checkIds(...ids: unknown[]) {
  if (!ids.every((id) => idSchema.safeParse(id).success)) notFound();
}

export type NewStudentState = {
  fieldErrors: Partial<Record<"name" | "pin", string[]>>;
  /** 다시 채울 이름. PIN은 돌려보내지 않습니다(화면에 남기지 않음). */
  name?: string;
  error?: string;
};

export async function addNewStudentAction(
  classId: string,
  _prev: NewStudentState,
  formData: FormData,
): Promise<NewStudentState> {
  checkIds(classId);
  const session = await requireClassAccess(classId);

  const name = String(formData.get("name") ?? "");
  const parsed = newStudentSchema.safeParse({
    name,
    pin: String(formData.get("pin") ?? ""),
  });
  if (!parsed.success) {
    return { name, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  const result = await addNewStudent(classId, parsed.data, session);
  switch (result.status) {
    case "missing":
      notFound();
    case "archived":
      return { name, fieldErrors: {}, error: ARCHIVED };
    case "name_taken":
      return { name, fieldErrors: { name: [NAME_TAKEN] } };
    case "added":
      logger.info(
        { userId: session.userId, classId, studentId: result.studentId },
        "새 학생을 등록했습니다.",
      );
      refresh();
      return { fieldErrors: {} };
  }
}

export type EnrollState = { error?: string };

/** 다른 반 학생을 이 반에 넣습니다. */
export async function enrollStudentAction(
  classId: string,
  _prev: EnrollState,
  formData: FormData,
): Promise<EnrollState> {
  checkIds(classId);
  const session = await requireClassAccess(classId);

  const studentId = formData.get("studentId");
  if (typeof studentId !== "string" || !idSchema.safeParse(studentId).success) {
    return { error: "넣을 학생을 고르세요." };
  }

  const result = await enrollExistingStudent(session, classId, studentId, session);
  switch (result.status) {
    case "missing":
      notFound();
    case "archived":
      return { error: ARCHIVED };
    case "name_taken":
      return {
        error: "이 반에 같은 이름의 학생이 있어 넣을 수 없습니다. 같은 사람이면 이미 등록되어 있습니다.",
      };
    case "unavailable":
      return { error: "넣을 수 없는 학생입니다. 목록을 다시 확인하세요." };
    case "already":
    case "added":
      if (result.status === "added") {
        logger.info({ userId: session.userId, classId, studentId }, "학생을 반에 넣었습니다.");
      }
      refresh();
      return {};
  }
}

/** 반에서 뺍니다. 제출·출석 기록은 남습니다. */
export async function removeStudentAction(
  classId: string,
  studentId: string,
): Promise<void> {
  checkIds(classId, studentId);
  const session = await requireClassAccess(classId);

  if ((await removeFromClass(classId, studentId, session)) === "removed") {
    logger.info({ userId: session.userId, classId, studentId }, "학생을 반에서 뺐습니다.");
  }
  // 이미 빠졌거나 보관된 반이면 바꾸지 않고 화면만 다시 그립니다.
  refresh();
}

export type ResetPinState = { error?: string; done?: boolean };

/** 학생 PIN을 다시 정합니다. PIN은 로그와 기록에 남기지 않습니다. */
export async function resetPinAction(
  classId: string,
  studentId: string,
  _prev: ResetPinState,
  formData: FormData,
): Promise<ResetPinState> {
  checkIds(classId, studentId);
  const session = await requireClassAccess(classId);

  const pin = pinSchema.safeParse(String(formData.get("pin") ?? ""));
  if (!pin.success) return { error: pin.error.issues[0].message };

  const result = await resetStudentPin(classId, studentId, pin.data, session);
  if (result === "archived") return { error: ARCHIVED };
  if (result === "missing") return { error: "이 반에 없는 학생입니다. 화면을 새로 고치세요." };

  logger.info({ userId: session.userId, classId, studentId }, "학생 PIN을 다시 정했습니다.");
  return { done: true };
}
