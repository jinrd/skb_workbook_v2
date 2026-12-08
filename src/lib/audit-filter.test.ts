import { describe, expect, it } from "vitest";
import { monthParam, parseAuditFilter, shiftMonth } from "./audit-filter";

describe("parseAuditFilter", () => {
  // UTC 2026-11-30 15:00 = KST 2026-12-01 00:00
  const kstDecFirst = new Date("2026-11-30T15:00:00.000Z");
  // UTC 2026-11-30 14:59 = KST 2026-11-30 23:59
  const kstNovLast = new Date("2026-11-30T14:59:59.999Z");

  it("월이 없으면 now가 속한 KST 달 (UTC로는 아직 11월이어도 12월)", () => {
    expect(parseAuditFilter({}, kstDecFirst)).toEqual({
      year: 2026,
      month: 12,
      classId: null,
    });
    expect(parseAuditFilter({}, kstNovLast)).toMatchObject({ month: 11 });
  });

  it("올바른 월과 반을 읽음", () => {
    expect(
      parseAuditFilter({ month: "2025-01", classId: "abc" }, kstDecFirst),
    ).toEqual({ year: 2025, month: 1, classId: "abc" });
  });

  it("잘못된 월은 이번 달로, 빈 반은 전체로", () => {
    for (const month of ["2026-13", "2026-1", "26-12", "abc", ""]) {
      expect(
        parseAuditFilter({ month, classId: "" }, kstDecFirst),
      ).toEqual({ year: 2026, month: 12, classId: null });
    }
  });

  it("같은 이름이 여러 번 오면 첫 값", () => {
    expect(
      parseAuditFilter({ month: ["2026-03", "2026-04"] }, kstDecFirst),
    ).toMatchObject({ year: 2026, month: 3 });
  });
});

describe("shiftMonth", () => {
  it("연도 경계를 넘음", () => {
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(2027, 1, -1)).toEqual({ year: 2026, month: 12 });
    expect(shiftMonth(2026, 6, 0)).toEqual({ year: 2026, month: 6 });
  });

  it("monthParam은 두 자리 월", () => {
    expect(monthParam(2026, 3)).toBe("2026-03");
  });
});
