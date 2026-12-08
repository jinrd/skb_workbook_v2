import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { buildAttendanceWorkbook, countAttendanceRows, summarizeAttendance, type AttendanceExportRow } from "./attendance-workbook";

// 시각은 KST(+09:00)로 적습니다. 테스트는 KST가 아닌 시간대에서 돕니다.
const kst = (text: string) => new Date(`${text}+09:00`);
const base = { className: "오전반" };
const rows: AttendanceExportRow[] = [
  // 00:00 수업에 23:55 입장(입장 허용). 날짜는 수업 시작(12-01) 기준, 9시간 밀리면 11-30으로 보입니다.
  {
    ...base,
    studentId: "s1",
    studentName: "김민지",
    classStart: kst("2026-12-01T00:00:00"),
    entryAt: kst("2026-11-30T23:55:00"),
    closesAt: kst("2026-12-01T02:10:00"),
    exitAt: kst("2026-12-01T01:25:00"),
    exitSource: "manual",
  },
  // 마감이 지났지만 아직 밤 10시 작업 전 → 마감 시각 자동 퇴실
  {
    ...base,
    studentId: "s1",
    studentName: "김민지",
    classStart: kst("2026-12-08T19:00:00"),
    entryAt: kst("2026-12-08T18:50:00"),
    closesAt: kst("2026-12-08T21:10:00"),
    exitAt: null,
    exitSource: null,
  },
  // 지금 수업 중
  {
    ...base,
    studentId: "s2",
    studentName: "가나다",
    classStart: kst("2026-12-08T21:00:00"),
    entryAt: kst("2026-12-08T21:02:00"),
    closesAt: kst("2026-12-08T23:10:00"),
    exitAt: null,
    exitSource: null,
  },
];
const now = kst("2026-12-08T21:30:00");

/** 읽어 들이면 시간 서식 숫자가 Date(1899-12-30 기준)로 옵니다. 초로 바꿉니다. */
function seconds(value: ExcelJS.CellValue): number {
  if (value instanceof Date) return Math.round((value.getTime() - Date.UTC(1899, 11, 30)) / 1000);
  return Math.round(Number(value) * 86400);
}

async function load() {
  const wb = new ExcelJS.Workbook();
  const buffer = await buildAttendanceWorkbook({ periodLabel: "2026년 12월", scopeLabel: "오전반", generatedAt: now, rows });
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  return wb;
}

describe("summarizeAttendance", () => {
  it("학생별 횟수·직접·자동·평균 머문 시간(수업 중은 평균에서 뺌)", () => {
    expect(summarizeAttendance(rows, now)).toEqual([
      { studentId: "s2", studentName: "가나다", count: 1, manual: 0, auto: 0, averageStaySeconds: null },
      // (90분 + 140분) / 2 = 115분
      { studentId: "s1", studentName: "김민지", count: 2, manual: 1, auto: 1, averageStaySeconds: 115 * 60 },
    ]);
  });
});

describe("buildAttendanceWorkbook", () => {
  it("두 시트, 제목·머리·고정·필터", async () => {
    const wb = await load();
    expect(wb.worksheets.map((w) => w.name)).toEqual(["학생별 요약", "출석 기록"]);
    const summary = wb.getWorksheet("학생별 요약")!;
    expect(summary.getCell("A1").value).toBe("2026년 12월 출석 학생별 요약");
    expect(summary.getCell("A2").value).toContain("2026-12-08 21:30");
    expect(summary.getRow(4).values).toEqual([undefined, "학생", "출석 횟수", "직접 퇴실", "자동 퇴실", "평균 머문 시간"]);
    expect(seconds(summary.getRow(6).getCell(5).value)).toBe(115 * 60);
    expect(summary.getRow(6).getCell(5).numFmt).toBe("[h]:mm:ss");

    const raw = wb.getWorksheet("출석 기록")!;
    expect(raw.views[0]).toMatchObject({ state: "frozen", ySplit: 4 });
    expect(raw.autoFilter).toBeTruthy();
    expect(raw.rowCount).toBe(4 + 3);
  });

  it("날짜는 수업 시작의 KST 날짜, 입실·퇴실은 KST 벽시계", async () => {
    const raw = (await load()).getWorksheet("출석 기록")!;
    const first = raw.getRow(5);
    expect((first.getCell(1).value as Date).toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect((first.getCell(4).value as Date).toISOString()).toBe("2026-11-30T23:55:00.000Z");
    expect((first.getCell(5).value as Date).toISOString()).toBe("2026-12-01T01:25:00.000Z");
    expect(seconds(first.getCell(6).value)).toBe(90 * 60);
    expect(first.getCell(7).value).toBe("직접");
  });

  it("마감이 지난 미퇴실은 마감 시각 자동, 수업 중은 퇴실 칸을 비움", async () => {
    const raw = (await load()).getWorksheet("출석 기록")!;
    const auto = raw.getRow(6);
    expect((auto.getCell(5).value as Date).toISOString()).toBe("2026-12-08T21:10:00.000Z");
    expect(auto.getCell(7).value).toBe("수업 끝 자동");
    const inClass = raw.getRow(7);
    expect(inClass.getCell(5).value).toBe("");
    expect(inClass.getCell(6).value).toBe("");
    expect(inClass.getCell(7).value).toBe("수업 중");
  });
});

describe("countAttendanceRows", () => {
  it("만든 파일을 다시 읽어 출석 기록 행 수를 센다(백업 확인용)", async () => {
    const buffer = await buildAttendanceWorkbook({ periodLabel: "2026년 12월", scopeLabel: "전체", generatedAt: kst("2026-12-09T00:00:00"), rows });
    expect(await countAttendanceRows(buffer)).toBe(rows.length);
    const empty = await buildAttendanceWorkbook({ periodLabel: "2026년 12월", scopeLabel: "전체", generatedAt: kst("2026-12-09T00:00:00"), rows: [] });
    expect(await countAttendanceRows(empty)).toBe(0);
  });
});
