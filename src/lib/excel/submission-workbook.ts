import ExcelJS from "exceljs";
import { summarizeByStudentTask, type StatInput } from "../submission-stats";
import { formatKstDateTime } from "../time";
import {
  addTable,
  addTitle,
  DURATION_FORMAT,
  formatChange,
  HEADER_ROW,
  toExcelDuration,
  toExcelKstDate,
} from "./common";

export { formatChange, toExcelDuration, toExcelKstDate } from "./common";

const FASTER_COLOR = "FF1B7F3B";

/**
 * 제출 기록 Excel(plans/export-spec.md 1장). 월간 내려받기와 연간 백업 배치가 같이 씁니다.
 * 시트: 요약 → 학생·과제별 → 제출 기록. 1~2행 제목, 4행 열 머리(고정, 자동 필터).
 *
 * 시간대: exceljs는 Date를 UTC 기준 Excel 일련값으로 적습니다. 그대로 넣으면 Excel에 UTC 시각이 보여
 * 한국 시간보다 9시간 이릅니다(v1의 9시간 밀림과 같은 종류). 그래서 KST 벽시계 값으로 옮긴 Date를 넣습니다.
 */

export type ExportRow = StatInput & {
  className: string;
  memo: string | null;
  photoCount: number;
  /** 지금 이 반에서 빠진 학생 */
  removed: boolean;
};

export type SubmissionWorkbookInput = {
  /** 제목에 쓰는 기간 이름. 예) "2026년 12월", "2023년" */
  periodLabel: string;
  /** 반 이름 또는 "전체" */
  scopeLabel: string;
  /** 표시용 기간 "2026-12-01 ~ 2026-12-31" */
  rangeText: string;
  generatedAt: Date;
  rows: ExportRow[];
};

export async function buildSubmissionWorkbook(input: SubmissionWorkbookInput): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SKB 실습 기록";
  workbook.created = input.generatedAt;
  const subtitle = `반: ${input.scopeLabel} · 만든 시각 ${formatKstDateTime(input.generatedAt)} (한국 시간)`;
  const rows = [...input.rows].sort((a, b) => a.submittedAt.getTime() - b.submittedAt.getTime());

  // 시트 1 "요약"
  const summary = workbook.addWorksheet("요약");
  addTitle(summary, `${input.periodLabel} 제출 기록 요약`, subtitle);
  addTable(
    summary,
    [
      { header: "항목", width: 16 },
      { header: "값", width: 28 },
    ],
    [
      ["기간", input.rangeText],
      ["반", input.scopeLabel],
      ["제출 건수", rows.length],
      ["학생 수", new Set(rows.map((r) => r.studentId)).size],
      ["과제 수", new Set(rows.map((r) => r.taskId)).size],
    ],
  );

  // 시트 2 "학생·과제별"
  const stats = summarizeByStudentTask(rows);
  const bySheet = workbook.addWorksheet("학생·과제별");
  addTitle(bySheet, `${input.periodLabel} 학생·과제별 완성 시간`, `${subtitle} · 최고 기록은 가장 짧은 시간, 변화는 마지막 − 첫 기록`);
  addTable(
    bySheet,
    [
      { header: "학생", width: 14 },
      { header: "과제", width: 18 },
      { header: "횟수", width: 8 },
      { header: "최고 기록", width: 12 },
      { header: "평균", width: 12 },
      { header: "첫 기록", width: 12 },
      { header: "마지막 기록", width: 12 },
      { header: "변화", width: 12 },
    ],
    stats.map((s) => [
      s.studentName,
      s.taskName,
      s.count,
      toExcelDuration(s.bestSeconds),
      toExcelDuration(s.averageSeconds),
      toExcelDuration(s.firstSeconds),
      toExcelDuration(s.lastSeconds),
      formatChange(s.changeSeconds),
    ]),
  );
  stats.forEach((s, i) => {
    const row = bySheet.getRow(HEADER_ROW + 1 + i);
    for (const col of [4, 5, 6, 7]) row.getCell(col).numFmt = DURATION_FORMAT;
    const change = row.getCell(8);
    change.alignment = { horizontal: "right" };
    if (s.changeSeconds < 0) change.font = { color: { argb: FASTER_COLOR } };
  });

  // 시트 3 "제출 기록"(한 줄 = 제출 1건)
  const raw = workbook.addWorksheet("제출 기록");
  addTitle(raw, `${input.periodLabel} 제출 기록`, subtitle);
  addTable(
    raw,
    [
      { header: "제출 일시", width: 18 },
      { header: "반", width: 14 },
      { header: "학생", width: 14 },
      { header: "과제", width: 18 },
      { header: "완성 시간", width: 12 },
      { header: "메모", width: 40 },
      { header: "사진", width: 8 },
      { header: "비고", width: 16 },
    ],
    rows.map((r) => [
      toExcelKstDate(r.submittedAt),
      r.className,
      r.studentName,
      r.taskName,
      toExcelDuration(r.durationSeconds),
      r.memo ?? "",
      r.photoCount,
      r.removed ? "반에서 뺀 학생" : "",
    ]),
  );
  rows.forEach((_, i) => {
    const row = raw.getRow(HEADER_ROW + 1 + i);
    row.getCell(1).numFmt = "yyyy-mm-dd hh:mm";
    row.getCell(5).numFmt = DURATION_FORMAT;
    row.getCell(6).alignment = { wrapText: true, vertical: "top" };
  });

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

/**
 * 만든 파일의 "제출 기록" 시트 행 수(머리 아래). 연간 백업을 다시 열어 DB 건수와 맞는지 확인할 때 씁니다.
 * 시트가 없거나 읽을 수 없으면 오류를 던집니다.
 */
export async function countSubmissionRows(buffer: Uint8Array): Promise<number> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  const sheet = workbook.getWorksheet("제출 기록");
  if (!sheet) throw new Error("백업 파일에 제출 기록 시트가 없습니다.");
  let count = 0;
  sheet.eachRow((row, index) => {
    if (index > HEADER_ROW && row.getCell(1).value !== null) count += 1;
  });
  return count;
}
