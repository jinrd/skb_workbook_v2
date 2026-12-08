import type { NextRequest } from "next/server";
import { getStaffSession } from "@/lib/authz";
import { buildSubmissionWorkbook } from "@/lib/excel/submission-workbook";
import { monthlyExportQuerySchema } from "@/lib/export-filters";
import { resolveExportScope } from "@/lib/export-scope";
import { logger } from "@/lib/logger";
import { kstDateText } from "@/lib/record-filters";
import { listExportRows } from "@/lib/submission-export";

/**
 * 월간 제출 기록 Excel(plans/export-spec.md 1장).
 * 반 하나는 관리자와 그 반 담당 강사, 전체 반(scope=all, 2026-12-08)은 관리자만 받습니다(보관된 반 포함).
 * 권한이 없거나 반이 없으면 404입니다.
 * GET /api/exports/submissions?classId=...&month=YYYY-MM
 * GET /api/exports/submissions?scope=all&month=YYYY-MM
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
  const rows = await listExportRows(classId, month);
  const buffer = await buildSubmissionWorkbook({
    periodLabel: month.label,
    scopeLabel: scope.name,
    rangeText: `${kstDateText(month.start)} ~ ${kstDateText(new Date(month.end.getTime() - 1))}`,
    generatedAt: now,
    rows,
  });
  logger.info(
    { userId: staff.userId, classId: classId ?? "all", month: month.key, rowCount: rows.length },
    "제출 기록 Excel을 내려받았습니다.",
  );

  const name = `제출기록_${month.key}_${scope.name}.xlsx`.replace(/[\\/:*?"<>|\r\n]/g, "_");
  return new Response(new Uint8Array(buffer), {
    headers: {
      ...noStore(),
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Length": String(buffer.byteLength),
      "Content-Disposition": `attachment; filename="submissions-${month.key}.xlsx"; filename*=UTF-8''${encodeURIComponent(name)}`,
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
