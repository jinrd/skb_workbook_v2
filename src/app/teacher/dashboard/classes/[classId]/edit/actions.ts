"use server";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/authz";
import { classSchema } from "@/lib/class-schemas";
import { getClassDetail, updateClass } from "@/lib/classes";
import { logger } from "@/lib/logger";

type FieldName = keyof typeof classSchema.shape;

export type UpdateClassState = {
  /** 사용자가 입력한 값. 저장하지 못해도 폼에 다시 채웁니다. */
  values: Partial<Record<FieldName, string>>;
  fieldErrors: Partial<Record<FieldName, string[]>>;
  /** 칸 하나가 아니라 폼 전체에 대한 안내(변경 없음) */
  message?: string;
};

/** FormData에서 필요한 칸만 문자열로 꺼냅니다. 없는 칸은 빈 문자열입니다. */
function readFields<F extends string>(
  formData: FormData,
  fields: F[],
): Record<F, string> {
  const values = {} as Record<F, string>;

  for (const field of fields) {
    const value = formData.get(field);
    values[field] = typeof value === "string" ? value : "";
  }
  return values;
}

/**
 * 반 정보와 설정을 고칩니다. 관리자만 합니다.
 * classId는 폼에서 bind로 넘기지만, 누구나 다른 값으로 직접 호출할 수 있으므로 여기서 다시 확인합니다.
 */
export async function updateClassAction(
  classId: string,
  _prevState: UpdateClassState,
  formData: FormData,
): Promise<UpdateClassState> {
  const session = await requireAdmin();
  if (!(await getClassDetail(classId))) notFound();

  const fields = Object.keys(classSchema.shape) as FieldName[];
  const values = readFields(formData, fields);
  const parsed = classSchema.safeParse(values);
  if (!parsed.success) {
    return { values, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  const result = await updateClass(classId, parsed.data, session);
  if (result === "missing") notFound();
  if (result === "archived") {
    return {
      values,
      fieldErrors: {},
      message: "보관된 반은 고칠 수 없습니다. 보관을 해제한 뒤 고치세요.",
    };
  }
  if (result === "unchanged") {
    return { values, fieldErrors: {}, message: "바뀐 내용이 없습니다." };
  }

  logger.info({ userId: session.userId, classId }, "반을 고쳤습니다.");
  redirect(`/teacher/dashboard/classes/${classId}`);
}
