import ExcelJS from "exceljs";
import { effectiveExit, EXIT_SOURCE_LABELS, staySeconds, type AttendanceTimes } from "../attendance-rules";
import { formatKstDateTime, kstDayRange } from "../time";
import { addTable, addTitle, DURATION_FORMAT, HEADER_ROW, toExcelDuration, toExcelKstDate } from "./common";

/**
 * 출석 Excel(plans/export-spec.md 2장, 2026-12-08). 시트: 학생별 요약 → 출석 기록.
 * 서식은 제출 Excel과 같습니다(./common). 날짜·입실·퇴실은 KST 벽시계 값으로 넣습니다.
 * 퇴실은 화면과 같은 규칙(effectiveExit)으로 계산해, 밤 10시 작업 전이어도 마감이 지난 출석은 자동 퇴실로 적습니다.
 */

export type AttendanceExportRow = AttendanceTimes & {
  studentId: string;
  studentName: string;
  className: string;
  classStart: Date;
};

export type AttendanceWorkbookInput = {
  /** 제목에 쓰는 기간 이름. 예) "2026년 12월" */
  periodLabel: string;
  /** 반 이름 */
  scopeLabel: string;
  generatedAt: Date;
  rows: AttendanceExportRow[];
};

export type StudentAttendanceSummary = {
  studentId: string;
  studentName: string;
  count: number;
  manual: number;
  auto: number;
  /** 퇴실한 출석의 평균 머문 시간(초, 반올림). 퇴실한 출석이 없으면 null */
  averageStaySeconds: number | null;
};

/** 학생별 요약(순수). 학생 이름 순(한국어), 같은 이름은 id 순 */
export function summarizeAttendance(rows: readonly AttendanceExportRow[], now: Date): StudentAttendanceSummary[] {
  const map = new Map<string, StudentAttendanceSummary & { staySum: number; exited: number }>();
  for (const row of rows) {
    const item = map.get(row.studentId) ?? {
      studentId: row.studentId,
      studentName: row.studentName,
      count: 0,
      manual: 0,
      auto: 0,
      averageStaySeconds: null,
      staySum: 0,
      exited: 0,
    };
    item.count += 1;
    const exit = effectiveExit(row, now);
    if (exit.status === "exited") {
      item[exit.source] += 1;
      item.staySum += staySeconds(row.entryAt, exit.exitAt);
      item.exited += 1;
    }
    map.set(row.studentId, item);
  }
  return [...map.values()]
    .map(({ staySum, exited, ...s }) => ({
      ...s,
      averageStaySeconds: exited === 0 ? null : Math.round(staySum / exited),
    }))
    .sort((a, b) => a.studentName.localeCompare(b.studentName, "ko") || a.studentId.localeCompare(b.studentId));
}

export async function buildAttendanceWorkbook(input: AttendanceWorkbookInput): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SKB 실습 기록";
  workbook.created = input.generatedAt;
  const now = input.generatedAt;
  const subtitle = `반: ${input.scopeLabel} · 만든 시각 ${formatKstDateTime(now)} (한국 시간)`;
  const rows = [...input.rows].sort(
    (a, b) =>
      a.classStart.getTime() - b.classStart.getTime() ||
      a.entryAt.getTime() - b.entryAt.getTime() ||
      a.studentName.localeCompare(b.studentName, "ko"),
  );

  // 시트 1 "학생별 요약"
  const stats = summarizeAttendance(rows, now);
  const summary = workbook.addWorksheet("학생별 요약");
  addTitle(summary, `${input.periodLabel} 출석 학생별 요약`, `${subtitle} · 평균 머문 시간은 퇴실한 출석만`);
  addTable(
    summary,
    [
      { header: "학생", width: 14 },
      { header: "출석 횟수", width: 10 },
      { header: "직접 퇴실", width: 10 },
      { header: "자동 퇴실", width: 10 },
      { header: "평균 머문 시간", width: 14 },
    ],
    stats.map((s) => [
      s.studentName,
      s.count,
      s.manual,
      s.auto,
      s.averageStaySeconds === null ? "" : toExcelDuration(s.averageStaySeconds),
    ]),
  );
  stats.forEach((_, i) => {
    summary.getRow(HEADER_ROW + 1 + i).getCell(5).numFmt = DURATION_FORMAT;
  });

  // 시트 2 "출석 기록"(한 줄 = 한 학생의 한 수업)
  const raw = workbook.addWorksheet("출석 기록");
  addTitle(raw, `${input.periodLabel} 출석 기록`, subtitle);
  addTable(
    raw,
    [
      { header: "날짜", width: 12 },
      { header: "반", width: 14 },
      { header: "학생", width: 14 },
      { header: "입실", width: 10 },
      { header: "퇴실", width: 10 },
      { header: "머문 시간", width: 12 },
      { header: "퇴실 방식", width: 14 },
    ],
    rows.map((r) => {
      const exit = effectiveExit(r, now);
      return [
        // 날짜는 수업 시작의 KST 날짜(입장 허용 때문에 입실이 전날 밤일 수 있음)
        toExcelKstDate(kstDayRange(r.classStart).start),
        r.className,
        r.studentName,
        toExcelKstDate(r.entryAt),
        exit.status === "exited" ? toExcelKstDate(exit.exitAt) : "",
        exit.status === "exited" ? toExcelDuration(staySeconds(r.entryAt, exit.exitAt)) : "",
        exit.status === "exited" ? EXIT_SOURCE_LABELS[exit.source] : "수업 중",
      ];
    }),
  );
  rows.forEach((_, i) => {
    const row = raw.getRow(HEADER_ROW + 1 + i);
    row.getCell(1).numFmt = "yyyy-mm-dd";
    row.getCell(4).numFmt = "hh:mm";
    row.getCell(5).numFmt = "hh:mm";
    row.getCell(6).numFmt = DURATION_FORMAT;
  });

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

/**
 * 저장한 백업 파일에서 "출석 기록" 시트의 데이터 행 수를 셉니다(연간·월간 정리가 지우기 전에 확인).
 * 시트가 없거나 읽을 수 없으면 오류를 던집니다.
 */
export async function countAttendanceRows(buffer: Uint8Array): Promise<number> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  const sheet = workbook.getWorksheet("출석 기록");
  if (!sheet) throw new Error("백업 파일에 출석 기록 시트가 없습니다.");
  let count = 0;
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber > HEADER_ROW && row.getCell(1).value !== null) count += 1;
  });
  return count;
}
