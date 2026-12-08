"use server";
import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireClassAccess } from "@/lib/authz";
import { logger } from "@/lib/logger";
import { addTask, moveTask, renameTask, setTaskHidden } from "@/lib/practice-tasks";
import { moveDirectionSchema, taskNameSchema } from "@/lib/task-schemas";

/**
 * 연습 과제 작업. 관리자와 그 반 담당 강사가 합니다(2026-12-06 결정).
 * classId·taskId는 bind로 받지만 누구나 다른 값으로 직접 호출할 수 있으므로,
 * requireClassAccess로 반 접근을 확인하고 과제가 이 반 것인지는 lib 함수가 트랜잭션 안에서 다시 봅니다.
 */

const idSchema = z.string().min(1).max(64);
const ARCHIVED = "보관된 반은 과제를 바꿀 수 없습니다.";
const NAME_TAKEN = "이 반에 같은 이름의 과제가 있습니다.";
const NAME_HIDDEN = "숨긴 과제에 같은 이름이 있습니다. 아래 '숨긴 과제'에서 다시 쓰세요.";

function checkIds(...ids: unknown[]) {
  if (!ids.every((id) => idSchema.safeParse(id).success)) notFound();
}

export type AddTaskState = {
  fieldErrors: { name?: string[] };
  /** 실패했을 때 다시 채울 이름 */
  name?: string;
  error?: string;
};

export async function addTaskAction(
  classId: string,
  _prev: AddTaskState,
  formData: FormData,
): Promise<AddTaskState> {
  checkIds(classId);
  const session = await requireClassAccess(classId);

  const raw = String(formData.get("name") ?? "");
  const parsed = taskNameSchema.safeParse(raw);
  if (!parsed.success) {
    return { name: raw, fieldErrors: { name: parsed.error.issues.map((i) => i.message) } };
  }

  const result = await addTask(classId, parsed.data, session);
  switch (result) {
    case "missing":
      notFound();
    case "archived":
      return { name: raw, fieldErrors: {}, error: ARCHIVED };
    case "name_taken":
      return { name: raw, fieldErrors: { name: [NAME_TAKEN] } };
    case "name_hidden":
      return { name: raw, fieldErrors: { name: [NAME_HIDDEN] } };
    case "added":
      logger.info({ userId: session.userId, classId }, "연습 과제를 추가했습니다.");
      refresh();
      return { fieldErrors: {} };
  }
}

export type RenameTaskState = {
  error?: string;
  done?: boolean;
  /** 실패했을 때 다시 채울 이름(제출 뒤 폼이 초기값으로 돌아가므로) */
  name?: string;
};

export async function renameTaskAction(
  classId: string,
  taskId: string,
  _prev: RenameTaskState,
  formData: FormData,
): Promise<RenameTaskState> {
  checkIds(classId, taskId);
  const session = await requireClassAccess(classId);

  const raw = String(formData.get("name") ?? "");
  const parsed = taskNameSchema.safeParse(raw);
  if (!parsed.success) return { name: raw, error: parsed.error.issues[0].message };

  const result = await renameTask(classId, taskId, parsed.data, session);
  switch (result) {
    case "archived":
      return { name: raw, error: ARCHIVED };
    case "missing":
      return { name: raw, error: "이 반에 없는 과제입니다. 화면을 새로 고치세요." };
    case "name_taken":
      return { name: raw, error: NAME_TAKEN };
    case "name_hidden":
      return { name: raw, error: NAME_HIDDEN };
    case "renamed":
      logger.info({ userId: session.userId, classId, taskId }, "연습 과제 이름을 바꿨습니다.");
      refresh();
      return { done: true };
    case "unchanged":
      return { done: true };
  }
}

async function setHidden(classId: string, taskId: string, hidden: boolean) {
  checkIds(classId, taskId);
  const session = await requireClassAccess(classId);
  if ((await setTaskHidden(classId, taskId, hidden, session)) === "changed") {
    logger.info(
      { userId: session.userId, classId, taskId },
      hidden ? "연습 과제를 숨겼습니다." : "숨긴 연습 과제를 다시 썼습니다.",
    );
  }
  // 이미 그 상태거나 보관된 반이면 바꾸지 않고 화면만 다시 그립니다.
  refresh();
}

export async function hideTaskAction(classId: string, taskId: string): Promise<void> {
  await setHidden(classId, taskId, true);
}

export async function unhideTaskAction(classId: string, taskId: string): Promise<void> {
  await setHidden(classId, taskId, false);
}

export async function moveTaskAction(
  classId: string,
  taskId: string,
  direction: unknown,
): Promise<void> {
  checkIds(classId, taskId);
  const parsed = moveDirectionSchema.safeParse(direction);
  if (!parsed.success) notFound();
  await requireClassAccess(classId);
  await moveTask(classId, taskId, parsed.data);
  refresh();
}
