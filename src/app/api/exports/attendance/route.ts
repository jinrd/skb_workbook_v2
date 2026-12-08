import type { NextRequest } from "next/server";
import { listAllAttendanceForBackup, listClassAttendance } from "@/lib/attendance";
import { getStaffSession } from "@/lib/authz";
import { buildAttendanceWorkbook } from "@/lib/excel/attendance-workbook";
import { monthlyExportQuerySchema } from "@/lib/export-filters";
import { resolveExportScope } from "@/lib/export-scope";
import { logger } from "@/lib/logger";

/**
 * 월간 출석 Excel(plans/export-spec.md 2장, 2026-12-08).
 * 반 하나는 관리자와 그 반 담당 강사, 전체 반(scope=all)은 관리자만 받습니다(보관된 반 포함).
 * 권한이 없거나 반이 없으면 404입니다. 출석은 수업 시작 시각의 KST 달로 나눕니다(출석 탭 화면과 같은 조회).
 * 전체 반의 "학생별 요약"은 학생 id로 묶어 여러 반 출석을 합칩니다(월간 정리 백업과 같은 조회).
 * GET /api/exports/attendance?classId=...&month=YYYY-MM
 * GET /api/exports/attendance?scope=all&month=YYYY-MM
 */

export async function GET(request: NextRequest) {
  const staff = await getStaffSession();
  if (!staff) return notFound();
  const parsed = monthlyExportQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return new Response("내려받을 반과 달을 다시 고르세요.", { status: 400, headers: noStore() });
  const { month } = parsed.data;
  const scope = await resolveExportScope(staff, parsed.data.classId);
  if (!scope) return notFound();
  const { classId } = scope;

  const now = new Date();
  const rows =
    classId === null
      ? await listAllAttendanceForBackup(month)
      : (await listClassAttendance(classId, month)).map((r) => ({ ...r, className: scope.name }));
  const buffer = await buildAttendanceWorkbook({
    periodLabel: month.label,
    scopeLabel: scope.name,
    generatedAt: now,
    rows,
  });
  logger.info(
    { userId: staff.userId, classId: classId ?? "all", month: month.key, rowCount: rows.length },
    "출석 Excel을 내려받았습니다.",
  );

  const name = `출석기록_${month.key}_${scope.name}.xlsx`.replace(/[\\/:*?"<>|\r\n]/g, "_");
  return new Response(new Uint8Array(buffer), {
    headers: {
      ...noStore(),
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Length": String(buffer.byteLength),
      "Content-Disposition": `attachment; filename="attendance-${month.key}.xlsx"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function noStore() {
  return { "Cache-Control": "no-store" };
}

function notFound() {
  return new Response(null, { status: 404, headers: noStore() });
}
