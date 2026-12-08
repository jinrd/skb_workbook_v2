import "server-only";
import type { StaffSession } from "./authz";
import { canAccessClass, getClassDetail } from "./classes";

/**
 * 월간 Excel의 범위 확인(2026-12-08). classId가 null이면 전체 반이고 관리자만 됩니다(보관된 반 포함).
 * 반 하나면 관리자와 그 반 담당 강사만 됩니다(보관된 반 포함). 안 되거나 반이 없으면 null(Route Handler가 404).
 */
export type ExportScope = { classId: string | null; name: string };

export async function resolveExportScope(staff: StaffSession, classId: string | null): Promise<ExportScope | null> {
  if (classId === null) return staff.role === "admin" ? { classId: null, name: "전체" } : null;
  if (!(await canAccessClass(staff, classId))) return null;
  const detail = await getClassDetail(classId);
  return detail ? { classId, name: detail.name } : null;
}
