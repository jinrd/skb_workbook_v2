"use server";
import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/authz";
import { regenerateJoinToken } from "@/lib/classes";
import { logger } from "@/lib/logger";

/** 반 QR 새로 만들기. 반 설정처럼 관리자만 합니다(permissions.md). */
export async function regenerateJoinTokenAction(classId: string): Promise<void> {
  if (!z.string().min(1).max(64).safeParse(classId).success) notFound();
  const session = await requireAdmin();
  const result = await regenerateJoinToken(classId, session);
  if (result === "missing") notFound();
  if (result === "regenerated") {
    logger.info({ userId: session.userId, classId }, "반 QR을 새로 만들었습니다.");
  }
  refresh();
}
