import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { buildSubmissionWorkbook, countSubmissionRows, formatChange, type ExportRow } from "./submission-workbook";

const base = {
  className: "오전반",
  memo: null,
  photoCount: 1,
  removed: false,
  taskSortOrder: 1,
};
const rows: ExportRow[] = [
  // KST 2026-12-01 00:00 (UTC로는 11-30). 9시간 밀리면 11-30 15:00로 보입니다.
  { ...base, studentId: "s1", studentName: "김민지", taskId: "t1", taskName: "커트 기본", submittedAt: new Date("2026-11-30T15:00:00Z"), durationSeconds: 1900, memo: "가이드\n라인", photoCount: 2 },
  { ...base, studentId: "s1", studentName: "김민지", taskId: "t1", taskName: "커트 기본", submittedAt: new Date("2026-12-03T01:42:00Z"), durationSeconds: 1385 },
  { ...base, studentId: "s2", studentName: "박서연", taskId: "t1", taskName: "커트 기본", submittedAt: new Date("2026-12-02T02:05:00Z"), durationSeconds: 1815, removed: true },
];

/** 읽어 들이면 exceljs가 시간 서식 숫자를 Date(1899-12-30 기준)로 돌려줍니다. 초로 바꿔 비교합니다. */
function seconds(value: ExcelJS.CellValue): number {
  if (value instanceof Date) return Math.round((value.getTime() - Date.UTC(1899, 11, 30)) / 1000);
  return Math.round(Number(value) * 86400);
}

async function load(buffer: Buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  return wb;
}

describe("buildSubmissionWorkbook", () => {
  it("세 시트, 제목·머리·고정·필터", async () => {
    const wb = await load(
      await buildSubmissionWorkbook({
        periodLabel: "2026년 12월",
        scopeLabel: "오전반",
        rangeText: "2026-12-01 ~ 2026-12-31",
        generatedAt: new Date("2026-12-31T09:00:00Z"),
        rows,
      }),
    );
    expect(wb.worksheets.map((w) => w.name)).toEqual(["요약", "학생·과제별", "제출 기록"]);
    const summary = wb.getWorksheet("요약")!;
    expect(summary.getCell("A1").value).toBe("2026년 12월 제출 기록 요약");
    expect(summary.getCell("A2").value).toContain("2026-12-31 18:00");
    expect(summary.getRow(7).values).toEqual([undefined, "제출 건수", 3]);
    expect(summary.getRow(8).values).toEqual([undefined, "학생 수", 2]);

    const raw = wb.getWorksheet("제출 기록")!;
    expect(raw.views[0]).toMatchObject({ state: "frozen", ySplit: 4 });
    expect(raw.autoFilter).toBeTruthy();
    expect(raw.getRow(4).getCell(1).value).toBe("제출 일시");
    expect(raw.rowCount).toBe(4 + 3);
  });

  it("제출 일시는 KST 벽시계, 완성 시간은 Excel 시간 값", async () => {
    const wb = await load(
      await buildSubmissionWorkbook({ periodLabel: "x", scopeLabel: "x", rangeText: "x", generatedAt: new Date(), rows }),
    );
    const first = wb.getWorksheet("제출 기록")!.getRow(5);
    const at = first.getCell(1).value as Date;
    // Excel에는 UTC 기준으로 저장되므로 UTC 필드가 곧 Excel에 보이는 시각입니다.
    expect(at.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(first.getCell(1).numFmt).toBe("yyyy-mm-dd hh:mm");
    expect(seconds(first.getCell(5).value)).toBe(1900);
    expect(first.getCell(5).numFmt).toBe("[h]:mm:ss");
    expect(first.getCell(6).value).toBe("가이드\n라인");
    expect(first.getCell(7).value).toBe(2);
    expect(wb.getWorksheet("제출 기록")!.getRow(6).getCell(8).value).toBe("반에서 뺀 학생");
  });

  it("학생·과제별: 최고·첫·마지막·변화(빨라지면 초록)", async () => {
    const wb = await load(
      await buildSubmissionWorkbook({ periodLabel: "x", scopeLabel: "x", rangeText: "x", generatedAt: new Date(), rows }),
    );
    const sheet = wb.getWorksheet("학생·과제별")!;
    const kim = sheet.getRow(5);
    expect(kim.getCell(1).value).toBe("김민지");
    expect(kim.getCell(3).value).toBe(2);
    expect(seconds(kim.getCell(4).value)).toBe(1385);
    expect(seconds(kim.getCell(5).value)).toBe(1643);
    expect(seconds(kim.getCell(6).value)).toBe(1900);
    expect(seconds(kim.getCell(7).value)).toBe(1385);
    expect(kim.getCell(8).value).toBe("-0:08:35");
    expect(kim.getCell(8).font?.color?.argb).toBe("FF1B7F3B");
    expect(sheet.getRow(6).getCell(1).value).toBe("박서연");
  });

  it("기록이 없어도 파일이 만들어짐", async () => {
    const wb = await load(
      await buildSubmissionWorkbook({ periodLabel: "x", scopeLabel: "x", rangeText: "x", generatedAt: new Date(), rows: [] }),
    );
    expect(wb.getWorksheet("요약")!.getRow(7).values).toEqual([undefined, "제출 건수", 0]);
  });
});

describe("formatChange", () => {
  it("부호와 h:mm:ss", () => {
    expect(formatChange(-515)).toBe("-0:08:35");
    expect(formatChange(3725)).toBe("+1:02:05");
    expect(formatChange(0)).toBe("0:00:00");
  });
});

describe("countSubmissionRows", () => {
  const input = { periodLabel: "2024년", scopeLabel: "전체", rangeText: "x", generatedAt: new Date() };
  it("다시 읽은 파일의 제출 기록 행 수(백업 확인용)", async () => {
    expect(await countSubmissionRows(await buildSubmissionWorkbook({ ...input, rows }))).toBe(3);
    expect(await countSubmissionRows(await buildSubmissionWorkbook({ ...input, rows: [] }))).toBe(0);
  });

  it("제출 기록 시트가 없으면 오류", async () => {
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet("다른 시트");
    const buffer = Buffer.from(await wb.xlsx.writeBuffer());
    await expect(countSubmissionRows(buffer)).rejects.toThrow();
  });
});
