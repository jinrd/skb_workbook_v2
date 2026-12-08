import type ExcelJS from "exceljs";

/**
 * 내보내기 Excel의 공통 서식(plans/export-spec.md 1장 "공통 서식"). 제출·출석 Excel이 같이 씁니다.
 * 1~2행 제목, 4행 열 머리(굵게·배경색), 머리 고정, 자동 필터.
 *
 * 시간대: exceljs는 Date를 UTC 기준 Excel 일련값으로 적습니다. 그대로 넣으면 Excel에 UTC 시각이 보여
 * 한국 시간보다 9시간 이릅니다. 그래서 KST 벽시계 값으로 옮긴 Date를 넣습니다(toExcelKstDate).
 */

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
export const HEADER_ROW = 4;
export const DURATION_FORMAT = "[h]:mm:ss";
const HEADER_FILL = "FFE7ECEA";

/** Excel 칸에 넣을 KST 벽시계 Date */
export function toExcelKstDate(date: Date): Date {
  return new Date(date.getTime() + KST_OFFSET_MS);
}

/** 초 → Excel 시간 값(하루 = 1) */
export function toExcelDuration(seconds: number): number {
  return seconds / 86_400;
}

/** 변화 글자. 음수 시간은 Excel 1900 날짜 체계에서 #### 로 보여 글자로 넣습니다. 예) -0:08:35 */
export function formatChange(seconds: number): string {
  const sign = seconds < 0 ? "-" : seconds > 0 ? "+" : "";
  const abs = Math.abs(seconds);
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = abs % 60;
  return `${sign}${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function addTitle(sheet: ExcelJS.Worksheet, title: string, subtitle: string) {
  sheet.getCell("A1").value = title;
  sheet.getCell("A1").font = { bold: true, size: 14 };
  sheet.getCell("A2").value = subtitle;
  sheet.getCell("A2").font = { size: 10, color: { argb: "FF5B6670" } };
}

export function addTable(
  sheet: ExcelJS.Worksheet,
  columns: { header: string; width: number }[],
  rows: (ExcelJS.CellValue | null)[][],
) {
  const header = sheet.getRow(HEADER_ROW);
  columns.forEach((c, i) => {
    sheet.getColumn(i + 1).width = c.width;
    const cell = header.getCell(i + 1);
    cell.value = c.header;
    cell.font = { bold: true };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL } };
    cell.alignment = { vertical: "middle" };
  });
  rows.forEach((values, r) => {
    const row = sheet.getRow(HEADER_ROW + 1 + r);
    values.forEach((v, c) => {
      row.getCell(c + 1).value = v;
    });
  });
  sheet.views = [{ state: "frozen", ySplit: HEADER_ROW }];
  sheet.autoFilter = {
    from: { row: HEADER_ROW, column: 1 },
    to: { row: HEADER_ROW + Math.max(rows.length, 1), column: columns.length },
  };
}

