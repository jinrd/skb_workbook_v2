"use server";
import { refresh } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin, requireStaff } from "@/lib/authz";
import { logger } from "@/lib/logger";
import { updateSchema } from "@/lib/update-schemas";
import { createUpdate, editUpdate, markUpdatesRead } from "@/lib/updates";

type FieldName = keyof typeof updateSchema.shape;

export type UpdateFormState = {
  /** 다시 채울 값 */
  values: Partial<Record<FieldName, string>>;
  fieldErrors: Partial<Record<FieldName, string[]>>;
};

const FIELDS = ["title", "body", "changeType", "version", "appliedOn", "targetPage"] as const;

function readForm(formData: FormData): Record<FieldName, string> {
  const out = {} as Record<FieldName, string>;
  for (const name of FIELDS) {
    const v = formData.get(name);
    out[name] = typeof v === "string" ? v : "";
  }
  return out;
}

/** 관리자만 새 글을 씁니다. */
export async function createUpdateAction(
  _prev: UpdateFormState,
  formData: FormData,
): Promise<UpdateFormState> {
  const session = await requireAdmin();
  const values = readForm(formData);
  const parsed = updateSchema.safeParse(values);
  if (!parsed.success) {
    return { values, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }
  const { id } = await createUpdate(session, parsed.data);
  logger.info({ userId: session.userId, updateId: id }, "업데이트 글을 썼습니다.");
  redirect("/teacher/dashboard/updates");
}

/** 관리자만 글을 고칩니다. id는 bind로 받지만 누구나 직접 호출할 수 있어 서버에서 다시 확인합니다. */
export async function editUpdateAction(
  updateId: string,
  _prev: UpdateFormState,
  formData: FormData,
): Promise<UpdateFormState> {
  const session = await requireAdmin();
  if (!z.string().min(1).max(64).safeParse(updateId).success) notFound();
  const values = readForm(formData);
  const parsed = updateSchema.safeParse(values);
  if (!parsed.success) {
    return { values, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }
  if (!(await editUpdate(session, updateId, parsed.data))) notFound();
  logger.info({ userId: session.userId, updateId }, "업데이트 글을 고쳤습니다.");
  redirect("/teacher/dashboard/updates");
}

/** 목록을 열면 지금까지의 글을 읽음으로 두고, 메뉴의 새 글 배지를 다시 그립니다. */
export async function markUpdatesReadAction(): Promise<void> {
  const session = await requireStaff();
  await markUpdatesRead(session.userId);
  refresh();
}
