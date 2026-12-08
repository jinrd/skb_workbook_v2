import type { NextRequest } from "next/server";
import { z } from "zod";
import { readAttachment } from "@/lib/attachment-store";
import { buildTrendCharts } from "@/lib/duration-trend";
import { getStaffSession } from "@/lib/authz";
import { logger } from "@/lib/logger";
import { loadPdfFonts } from "@/lib/pdf/fonts";
import { buildStudentMonthlyPdf, type PdfRecord } from "@/lib/pdf/student-monthly-pdf";
import { parseStudentRecordFilter } from "@/lib/student-record-filters";
import { shouldShowClass, taskStats } from "@/lib/student-record-view";
import { getStudentScope, listPhotoFiles, listStudentSubmissions } from "@/lib/student-records";
import { kstDateText } from "@/lib/record-filters";

/**
 * 학생 월간 실기 기록 PDF(plans/export-spec.md 3장, 2026-12-08).
 * 학생 상세 화면과 같은 범위(getStudentScope)와 필터(parseStudentRecordFilter)를 씁니다(permissions.md).
 * 학생이 없거나 볼 수 없으면 404, 필터 값이 잘못되면 400입니다(화면처럼 기본값으로 바꾸지 않음).
 * GET /api/exports/student-pdf?studentId=...&month=YYYY-MM[&classId=][&taskId=][&download=1]
 * 기본은 브라우저에서 바로 열고(미리 보기), download=1이면 내려받습니다.
 */

const ACADEMY_NAME = "SKB 미용학원";

export async function GET(request: NextRequest) {
  const staff = await getStaffSession();
  if (!staff) return notFound();
  const params = Object.fromEntries(request.nextUrl.searchParams);
  const studentId = z.uuid().safeParse(params.studentId);
  if (!studentId.success) return notFound();
  const scope = await getStudentScope(staff, studentId.data);
  if (!scope) return notFound();

  const { filter, invalid } = parseStudentRecordFilter(
    params,
    { classes: scope.classes.map((c) => ({ id: c.id, taskIds: c.tasks.map((t) => t.id) })) },
    new Date(),
  );
  if (invalid) return new Response("PDF 조건을 다시 고르세요.", { status: 400, headers: noStore() });

  const submissions = await listStudentSubmissions(scope, filter);
  const files = await listPhotoFiles(submissions.flatMap((s) => s.photoIds));
  let missingPhotos = 0;
  const records: PdfRecord[] = [];
  for (const s of submissions) {
    const photos: PdfRecord["photos"] = [];
    for (const id of s.photoIds) {
      const file = files.get(id);
      const bytes = file ? await readAttachment(file.path) : null;
      if (!file || !bytes) {
        missingPhotos += 1;
        continue;
      }
      photos.push({ bytes, width: file.width, height: file.height });
    }
    records.push({ ...s, photos });
  }

  const showClass = shouldShowClass(filter.classId, scope.classes.length);
  const cls = scope.classes.find((c) => c.id === filter.classId);
  const task = cls?.tasks.find((t) => t.id === filter.taskId);
  const dot = (d: Date) => kstDateText(d).replaceAll("-", ".");
  const pdf = await buildStudentMonthlyPdf({
    academyName: ACADEMY_NAME,
    studentName: scope.student.name,
    monthLabel: filter.month.label,
    rangeText: `${dot(filter.month.start)} ~ ${dot(new Date(filter.month.end.getTime() - 1))}`,
    classLabel: cls?.name ?? "전체",
    taskLabel: task?.name ?? "전체",
    stats: taskStats(submissions, showClass),
    // 추이는 PDF와 같은 달·반·과제의 기록으로 그립니다(2026-12-08 사용자 결정, 화면의 3/6/12개월 차트와 기간이 다름).
    trends: buildTrendCharts(submissions, showClass),
    records,
    fonts: await loadPdfFonts(),
  });
  // 학생 이름은 로그에 남기지 않습니다.
  logger.info(
    { userId: staff.userId, studentId: scope.student.id, month: filter.month.key, records: records.length, missingPhotos },
    "학생 월간 PDF를 만들었습니다.",
  );

  const name = `실기기록_${filter.month.key}_${scope.student.name}.pdf`.replace(/[\\/:*?"<>|\r\n]/g, "_");
  const disposition = params.download === "1" ? "attachment" : "inline";
  return new Response(new Uint8Array(pdf), {
    headers: {
      ...noStore(),
      "Content-Type": "application/pdf",
      "Content-Length": String(pdf.byteLength),
      "Content-Disposition": `${disposition}; filename="student-record-${filter.month.key}.pdf"; filename*=UTF-8''${encodeURIComponent(name)}`,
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
