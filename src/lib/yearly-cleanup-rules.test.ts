import { describe, expect, it } from "vitest";
import { backupFileNames, cleanupTargetYear, isCleanableYear } from "./yearly-cleanup-rules";

describe("cleanupTargetYear", () => {
  it("KST 1월 1일 0시에 대상 연도가 바뀐다(UTC로는 전날 15시)", () => {
    expect(cleanupTargetYear(new Date("2024-12-31T23:59:59+09:00"))).toBe(2022);
    expect(cleanupTargetYear(new Date("2025-01-01T00:00:00+09:00"))).toBe(2023);
    // UTC 날짜로 계산하면 아직 2024년이라 틀립니다.
    expect(cleanupTargetYear(new Date("2024-12-31T15:00:00Z"))).toBe(2023);
  });
});

describe("isCleanableYear", () => {
  const now = new Date("2026-12-08T10:00:00+09:00");
  it("2년 전 해까지만 정리할 수 있다", () => {
    expect(isCleanableYear(2024, now)).toBe(true);
    expect(isCleanableYear(2023, now)).toBe(true);
    expect(isCleanableYear(2025, now)).toBe(false);
    expect(isCleanableYear(2026, now)).toBe(false);
    expect(isCleanableYear(2024.5, now)).toBe(false);
  });
});

describe("backupFileNames", () => {
  it("기본 이름과 KST 시각을 붙인 대체 이름", () => {
    expect(backupFileNames(2024, new Date("2026-01-01T00:00:05+09:00"))).toEqual({
      name: "제출기록_백업_2024.xlsx",
      fallbackName: "제출기록_백업_2024_20260101-000005.xlsx",
    });
  });
});
