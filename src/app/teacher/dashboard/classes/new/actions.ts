"use server";
import { requireAdmin } from "@/lib/authz";
import { classSchema } from "@/lib/class-schemas";
import { createClass } from "@/lib/classes";
import { logger } from "@/lib/logger";
import { redirect } from "next/navigation";
import { z } from "zod";

type FieldName = keyof typeof classSchema.shape;

export type CreateClassState = {
  /** 사용자가 입력한 값. 검증에 실패해도 폼에 다시 채웁니다. */
  values: Partial<Record<FieldName, string>>;
  fieldErrors: Partial<Record<FieldName, string[]>>;
};

/** 관리자만 반을 만들 수 있습니다. */
export async function createClassAction(
  _prevState: CreateClassState,
  formData: FormData,
): Promise<CreateClassState> {
  const session = await requireAdmin();

  const values: Partial<Record<FieldName, string>> = {};

  for (const field of Object.keys(classSchema.shape) as FieldName[]) {
    const value = formData.get(field);
    values[field] = typeof value === "string" ? value : "";
  }

  const parsed = classSchema.safeParse(values);
  if (!parsed.success) {
    return { values, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  const classId = await createClass(parsed.data, session);
  logger.info({ userId: session.userId, classId }, "반을 만들었습니다.");

  redirect("/teacher/dashboard/classes");
}
