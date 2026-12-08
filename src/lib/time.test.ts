import { describe, expect, it } from "vitest";
import {
  formatKstDate,
  formatKstDateTime,
  formatKstIso,
  formatKstTime,
  formatKstDayTime,
  kstDayRange,
  kstMonthRange,
  kstYearRange,
  toKstParts,
} from "./time";

describe("KST 날짜 경계", () => {
  it("UTC 14:59는 KST 같은 날 23:59", () => {
    const d = new Date("2026-03-31T14:59:59.999Z");
    expect(formatKstDateTime(d)).toBe("2026-03-31 23:59:59");
  });

  it("UTC 15:00은 KST 다음 날 00:00 (v1 9시간 밀림 버그 방지)", () => {
    const d = new Date("2026-03-31T15:00:00.000Z");
    expect(formatKstDate(d)).toBe("2026-04-01");
    expect(toKstParts(d)).toMatchObject({ month: 4, day: 1, hour: 0 });
  });

  it("연도 경계: UTC 12/31 15:00은 KST 1/1", () => {
    const d = new Date("2026-12-31T15:00:00.000Z");
    expect(formatKstDate(d)).toBe("2027-01-01");
  });

  it("요일은 KST 기준", () => {
    // 2026-11-29(일) 23:30 KST = 2026-11-29T14:30Z, 2026-11-30(월) 00:30 KST = 2026-11-29T15:30Z
    expect(toKstParts(new Date("2026-11-29T14:30:00Z")).weekday).toBe(0);
    expect(toKstParts(new Date("2026-11-29T15:30:00Z")).weekday).toBe(1);
  });

  it("하루 범위는 KST 00:00 ~ 다음 날 00:00", () => {
    const { start, end } = kstDayRange(new Date("2026-04-01T02:00:00Z"));
    expect(start.toISOString()).toBe("2026-03-31T15:00:00.000Z");
    expect(end.toISOString()).toBe("2026-04-01T15:00:00.000Z");
  });

  it("월 범위: 12월은 다음 해 1월 1일 KST 00:00까지", () => {
    const { start, end } = kstMonthRange(2026, 12);
    expect(start.toISOString()).toBe("2026-11-30T15:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-31T15:00:00.000Z");
  });

  it("월 범위: 윤년 2월", () => {
    const { end } = kstMonthRange(2028, 2);
    expect(formatKstDate(new Date(end.getTime() - 1))).toBe("2028-02-29");
  });

  it("잘못된 월은 거부", () => {
    expect(() => kstMonthRange(2026, 13)).toThrow(RangeError);
    expect(() => kstMonthRange(2026, 0)).toThrow(RangeError);
  });

  it("로그용 ISO 문자열은 +09:00", () => {
    expect(formatKstIso(new Date("2026-03-31T15:00:00.123Z"))).toBe(
      "2026-04-01T00:00:00.123+09:00",
    );
  });
});

describe("formatKstTime / formatKstDayTime", () => {
  it("UTC 시각을 KST로(날짜가 넘어가는 경우)", () => {
    const d = new Date("2026-12-06T15:05:00.000Z"); // KST 12-07(월) 00:05
    expect(formatKstTime(d)).toBe("00:05");
    expect(formatKstDayTime(d)).toBe("12월 7일 (월) 00:05");
  });
});

describe("kstYearRange", () => {
  it("KST 12-31 23:59:59는 그해, 01-01 00:00은 다음 해", () => {
    const { start, end } = kstYearRange(2024);
    expect(start.toISOString()).toBe("2023-12-31T15:00:00.000Z");
    expect(end.toISOString()).toBe("2024-12-31T15:00:00.000Z");
    const last = new Date("2024-12-31T23:59:59+09:00");
    const next = new Date("2025-01-01T00:00:00+09:00");
    expect(last >= start && last < end).toBe(true);
    expect(next >= start && next < end).toBe(false);
  });
});
