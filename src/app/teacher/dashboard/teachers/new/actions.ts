"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/authz";
import { logger } from "@/lib/logger";
import { createTeacher } from "@/lib/staff";
import { createTeacherSchema } from "@/lib/staff-schemas";

type FieldName = keyof typeof createTeacherSchema.shape;

export type CreateTeacherState = {
  /** 다시 채울 값. 비밀번호는 돌려보내지 않습니다(화면에 남기지 않음). */
  values: { name?: string; username?: string };
  fieldErrors: Partial<Record<FieldName, string[]>>;
};

function readString(formData: FormData, name: FieldName): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/** 관리자만 강사 계정을 만듭니다. 역할은 언제나 강사(user)입니다. 폼에서 역할을 받지 않습니다. */
export async function createTeacherAction(
  _prevState: CreateTeacherState,
  formData: FormData,
): Promise<CreateTeacherState> {
  const session = await requireAdmin();

  const input = {
    name: readString(formData, "name"),
    username: readString(formData, "username"),
    password: readString(formData, "password"),
  };
  const values = { name: input.name, username: input.username };

  const parsed = createTeacherSchema.safeParse(input);
  if (!parsed.success) {
    return { values, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  const result = await createTeacher(parsed.data, session);
  if (result === "username_taken") {
    return {
      values,
      fieldErrors: {
        username: ["이미 쓰는 아이디입니다. 다른 아이디를 정하세요."],
      },
    };
  }

  // 로그에는 계정 id만 남깁니다(이름·아이디·비밀번호는 남기지 않음).
  logger.info(
    { userId: session.userId, teacherId: result.userId },
    "강사 계정을 만들었습니다.",
  );
  redirect(`/teacher/dashboard/teachers/${result.userId}`);
}
