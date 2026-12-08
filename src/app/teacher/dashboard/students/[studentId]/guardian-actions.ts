"use server";
import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/authz";
import { issueGuardianLink, revokeGuardianLink } from "@/lib/guardian";
import { logger } from "@/lib/logger";

/**
 * 보호자 링크 발급·폐기. studentId는 bind로 받지만 누구나 다른 값으로 직접 호출할 수 있으므로,
 * 학생 범위(관리자 전체, 강사는 담당 반에 지금 등록된 학생)를 lib 함수가 서버에서 다시 확인합니다.
 * 범위 밖이면 학생이 없을 때와 똑같이 404입니다. 주소(토큰)는 로그에 남기지 않습니다.
 */

function checkId(studentId: unknown): asserts studentId is string {
  if (!z.string().min(1).max(64).safeParse(studentId).success) notFound();
}

export type IssueState = { url?: string };

export async function issueGuardianLinkAction(studentId: string): Promise<IssueState> {
  checkId(studentId);
  const session = await requireStaff();
  const result = await issueGuardianLink(session, studentId);
  if (result === "forbidden") notFound();
  logger.info({ userId: session.userId, studentId }, "보호자 링크를 발급했습니다.");
  refresh();
  return { url: result.url };
}

export async function revokeGuardianLinkAction(studentId: string): Promise<void> {
  checkId(studentId);
  const session = await requireStaff();
  const result = await revokeGuardianLink(session, studentId);
  if (result === "forbidden") notFound();
  if (result === "revoked") logger.info({ userId: session.userId, studentId }, "보호자 링크를 폐기했습니다.");
  refresh();
}
