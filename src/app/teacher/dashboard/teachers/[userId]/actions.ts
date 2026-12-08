"use server";
import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/authz";
import { logger } from "@/lib/logger";
import { resetTeacherPassword, setTeacherSuspended } from "@/lib/staff";
import { resetPasswordSchema } from "@/lib/staff-schemas";

/**
 * 강사 계정 작업. 모두 관리자만 합니다.
 * userId는 bind로 받지만 누구나 다른 값으로 직접 호출할 수 있으므로, 대상이 강사인지는 lib 함수가 다시 확인합니다
 * (관리자 계정과 없는 계정은 바꾸지 않음).
 */

const userIdSchema = z.string().min(1).max(64);

async function setSuspended(userId: unknown, suspended: boolean): Promise<void> {
  const session = await requireAdmin();
  const parsed = userIdSchema.safeParse(userId);
  if (!parsed.success) notFound();

  const result = await setTeacherSuspended(parsed.data, suspended, session);
  if (result === "unavailable") notFound();
  if (result === "changed") {
    logger.info(
      { userId: session.userId, teacherId: parsed.data },
      suspended ? "강사 계정을 정지했습니다." : "강사 계정 정지를 풀었습니다.",
    );
  }
  // 상세 화면을 다시 그려 상태 안내와 버튼이 바뀌게 합니다.
  refresh();
}

export async function suspendTeacherAction(userId: string): Promise<void> {
  await setSuspended(userId, true);
}

export async function unsuspendTeacherAction(userId: string): Promise<void> {
  await setSuspended(userId, false);
}

export type ResetPasswordState = {
  error?: string;
  /** 바꾸기에 성공하면 true. 화면이 안내를 보여 주고 칸을 닫습니다. */
  done?: boolean;
};

/** 새 비밀번호로 바꾸고 그 강사의 로그인을 모두 끊습니다. 비밀번호는 로그와 기록에 남기지 않습니다. */
export async function resetPasswordAction(
  userId: string,
  _prevState: ResetPasswordState,
  formData: FormData,
): Promise<ResetPasswordState> {
  const session = await requireAdmin();
  const id = userIdSchema.safeParse(userId);
  if (!id.success) notFound();

  const value = formData.get("password");
  const parsed = resetPasswordSchema.safeParse({
    password: typeof value === "string" ? value : "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  if (!(await resetTeacherPassword(id.data, parsed.data.password, session))) {
    notFound();
  }
  logger.info(
    { userId: session.userId, teacherId: id.data },
    "강사 비밀번호를 다시 정했습니다.",
  );
  return { done: true };
}
