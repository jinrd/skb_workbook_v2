import { describe, expect, it } from "vitest";
import { exportMonthSchema, monthlyExportQuerySchema, recentMonths } from "./export-filters";

describe("exportMonthSchema", () => {
  it("KST 월 경계", () => {
    const m = exportMonthSchema.parse("2026-12");
    expect(m.label).toBe("2026년 12월");
    expect(m.start.toISOString()).toBe("2026-11-30T15:00:00.000Z"); // KST 12-01 00:00
    expect(m.end.toISOString()).toBe("2026-12-31T15:00:00.000Z"); // KST 2027-01-01 00:00
  });

  it("잘못된 달", () => {
    for (const v of ["2026-13", "2026-00", "2026-1", "26-12", "2026-12-01", ""]) {
      expect(exportMonthSchema.safeParse(v).success).toBe(false);
    }
  });
});

describe("recentMonths", () => {
  it("이번 달(KST)부터 24개, 해를 넘김", () => {
    // UTC 12-31 15:30 = KST 2027-01-01 00:30
    const months = recentMonths(new Date("2026-12-31T15:30:00Z"));
    expect(months).toHaveLength(24);
    expect(months[0]).toEqual({ key: "2027-01", label: "2027년 1월" });
    expect(months[1].key).toBe("2026-12");
    expect(months[23].key).toBe("2025-02");
  });
});

describe("monthlyExportQuerySchema", () => {
  const classId = "3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";

  it("반 하나", () => {
    const q = monthlyExportQuerySchema.parse({ classId, month: "2026-12" });
    expect(q.classId).toBe(classId);
    expect(q.month.key).toBe("2026-12");
  });

  it("전체 반은 classId가 null", () => {
    const q = monthlyExportQuerySchema.parse({ scope: "all", month: "2027-01" });
    expect(q.classId).toBeNull();
    expect(q.month.start.toISOString()).toBe("2026-12-31T15:00:00.000Z"); // KST 2027-01-01 00:00
  });

  it("둘 다 있거나 둘 다 없거나 다른 scope면 거부", () => {
    for (const v of [
      { classId, scope: "all", month: "2026-12" },
      { month: "2026-12" },
      { scope: "mine", month: "2026-12" },
      { classId: "not-uuid", month: "2026-12" },
      { scope: "all", month: "2026-13" },
    ]) {
      expect(monthlyExportQuerySchema.safeParse(v).success).toBe(false);
    }
  });
});
