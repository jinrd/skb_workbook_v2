import { describe, expect, it } from "vitest";
import {
  attendanceBackupFileNames,
  attendanceCleanupTargetMonth,
  isCleanableMonth,
  monthKey,
} from "./attendance-cleanup-rules";

describe("attendanceCleanupTargetMonth", () => {
  it("KST 1일 0시에 대상 달이 바뀐다(UTC로는 전날 15시)", () => {
    expect(attendanceCleanupTargetMonth(new Date("2027-01-31T23:59:59+09:00"))).toEqual({ year: 2025, month: 12 });
    expect(attendanceCleanupTargetMonth(new Date("2027-02-01T00:00:00+09:00"))).toEqual({ year: 2026, month: 1 });
    expect(attendanceCleanupTargetMonth(new Date("2027-01-31T15:00:00Z"))).toEqual({ year: 2026, month: 1 });
  });
  it("해가 넘어가는 달: 1월은 전전해 12월, 2월은 전해 1월", () => {
    expect(attendanceCleanupTargetMonth(new Date("2027-01-01T00:00:00+09:00"))).toEqual({ year: 2025, month: 12 });
    expect(attendanceCleanupTargetMonth(new Date("2026-12-08T10:00:00+09:00"))).toEqual({ year: 2025, month: 11 });
  });
});

describe("isCleanableMonth", () => {
  const now = new Date("2027-02-01T00:00:00+09:00");
  it("1년이 지난 달까지만(2026-01 이전)", () => {
    expect(isCleanableMonth({ year: 2026, month: 1 }, now)).toBe(true);
    expect(isCleanableMonth({ year: 2025, month: 7 }, now)).toBe(true);
    expect(isCleanableMonth({ year: 2026, month: 2 }, now)).toBe(false);
    expect(isCleanableMonth({ year: 2027, month: 1 }, now)).toBe(false);
  });
  it("잘못된 값은 거부", () => {
    expect(isCleanableMonth({ year: 2025, month: 13 }, now)).toBe(false);
    expect(isCleanableMonth({ year: 2025, month: 0 }, now)).toBe(false);
    expect(isCleanableMonth({ year: 2025.5, month: 1 }, now)).toBe(false);
  });
});

describe("이름", () => {
  it("monthKey와 백업 파일 이름", () => {
    expect(monthKey({ year: 2026, month: 1 })).toBe("2026-01");
    expect(attendanceBackupFileNames({ year: 2026, month: 1 }, new Date("2027-02-01T00:00:05+09:00"))).toEqual({
      name: "출석기록_백업_2026-01.xlsx",
      fallbackName: "출석기록_백업_2026-01_20270201-000005.xlsx",
    });
  });
});
