"use server";
import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/authz";
import { getClassDetail, setClassArchived } from "@/lib/classes";
import { logger } from "@/lib/logger";

/**
 * 반을 보관하거나 보관을 해제합니다. 관리자만 합니다(permissions.md).
 * classId는 bind로 받지만 누구나 다른 값으로 직접 호출할 수 있으므로 여기서 권한과 반 존재를 다시 확인합니다.
 * 반을 지우지 않으므로 출석·제출 기록은 그대로 남습니다.
 */
async function setArchived(classId: string, archived: boolean): Promise<void> {
  const session = await requireAdmin();
  if (!(await getClassDetail(classId))) notFound();

  if (await setClassArchived(classId, archived, session)) {
    logger.info(
      { userId: session.userId, classId },
      archived ? "반을 보관했습니다." : "반 보관을 해제했습니다.",
    );
  }
  // 반 상세를 다시 그려 보관 안내와 버튼이 바뀌게 합니다.
  refresh();
}

export async function archiveClassAction(classId: string): Promise<void> {
  await setArchived(classId, true);
}

export async function unarchiveClassAction(classId: string): Promise<void> {
  await setArchived(classId, false);
}
