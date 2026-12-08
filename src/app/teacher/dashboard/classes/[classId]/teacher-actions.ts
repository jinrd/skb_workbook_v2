"use server";
import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/authz";
import { assignTeacher, removeTeacher } from "@/lib/class-teachers";
import { getClassDetail } from "@/lib/classes";
import { logger } from "@/lib/logger";

export type AssignTeacherState = {
  /** 칸 아래에 보여 줄 오류. 없으면 성공했거나 아직 저장하지 않은 상태입니다. */
  error?: string;
};

const userIdSchema = z.string().trim().min(1, "추가할 강사를 고르세요.");

/**
 * 반에 담당 강사를 지정합니다. 관리자만 합니다.
 * classId는 bind로 받지만 누구나 다른 값으로 직접 호출할 수 있으므로 여기서 권한과 반 존재를 다시 확인합니다.
 */
export async function assignTeacherAction(
  classId: string,
  _prevState: AssignTeacherState,
  formData: FormData,
): Promise<AssignTeacherState> {
  const session = await requireAdmin();
  const detail = await getClassDetail(classId);
  if (!detail) notFound();
  // 보관된 반은 읽기 전용입니다. 화면에서 칸을 숨겨도 직접 호출할 수 있어 여기서 막습니다.
  if (detail.archivedAt) {
    return { error: "보관된 반은 담당 강사를 바꿀 수 없습니다." };
  }

  const parsed = userIdSchema.safeParse(formData.get("userId") ?? "");
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const result = await assignTeacher(classId, parsed.data, session);
  if (result === "unavailable") {
    return { error: "추가할 수 없는 강사입니다. 목록을 다시 확인하세요." };
  }

  if (result === "added") {
    logger.info(
      { userId: session.userId, classId, teacherId: parsed.data },
      "담당 강사를 지정했습니다.",
    );
  }
  // 지금 화면(반 상세)을 다시 그려 목록과 선택지를 새로 받습니다.
  refresh();
  return {};
}

/** 담당 강사를 해제합니다. 관리자만 합니다. 다시 추가하면 되돌릴 수 있어 확인창을 띄우지 않습니다. */
export async function removeTeacherAction(
  classId: string,
  teacherId: string,
): Promise<void> {
  const session = await requireAdmin();
  const detail = await getClassDetail(classId);
  if (!detail) notFound();
  // 보관된 반은 읽기 전용입니다. 아무것도 바꾸지 않고 화면만 다시 그립니다.
  if (detail.archivedAt) {
    refresh();
    return;
  }
  // bind로 넘긴 값도 직접 호출하면 아무 값이나 올 수 있습니다.
  if (typeof teacherId !== "string") notFound();

  if (await removeTeacher(classId, teacherId, session)) {
    logger.info(
      { userId: session.userId, classId, teacherId },
      "담당 강사를 해제했습니다.",
    );
  }
  refresh();
}
