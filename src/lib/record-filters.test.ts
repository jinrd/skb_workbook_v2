import { describe, expect, it } from "vitest";
import { addDays, kstDateText, parseRecordRange, quickRanges } from "./record-filters";

// 테스트는 KST가 아닌 시간대(America/Los_Angeles)에서 돕니다.
const at = (iso: string) => new Date(iso);

describe("kstDateText", () => {
  it("KST 자정 전후", () => {
    expect(kstDateText(at("2026-12-06T14:59:59Z"))).toBe("2026-12-06"); // KST 23:59:59
    expect(kstDateText(at("2026-12-06T15:00:00Z"))).toBe("2026-12-07"); // KST 00:00
  });
});

describe("parseRecordRange", () => {
  const now = at("2026-12-06T15:30:00Z"); // KST 12월 7일 00:30

  it("값이 없으면 KST 오늘 하루", () => {
    const { range, invalid } = parseRecordRange({}, now);
    expect(invalid).toBe(false);
    expect(range.from).toBe("2026-12-07");
    expect(range.start.toISOString()).toBe("2026-12-06T15:00:00.000Z");
    expect(range.end.toISOString()).toBe("2026-12-07T15:00:00.000Z");
    expect(range.days).toBe(1);
  });

  it("기간은 끝 날을 포함하고 KST 자정 경계", () => {
    const { range } = parseRecordRange({ from: "2026-11-30", to: "2026-12-01" }, now);
    expect(range.start.toISOString()).toBe("2026-11-29T15:00:00.000Z");
    expect(range.end.toISOString()).toBe("2026-12-01T15:00:00.000Z");
    expect(range.days).toBe(2);
  });

  it("from만 있으면 그날 하루, 배열이면 첫 값", () => {
    expect(parseRecordRange({ from: "2026-12-01" }, now).range.to).toBe("2026-12-01");
    expect(parseRecordRange({ from: ["2026-12-02", "x"], to: "2026-12-03" }, now).range.from).toBe("2026-12-02");
  });

  it("잘못된 날짜, 뒤집힌 기간, 31일 초과는 오늘로 돌리고 invalid", () => {
    for (const input of [
      { from: "2026-02-30" },
      { from: "2026-12-05", to: "2026-12-01" },
      { from: "abc" },
      { from: "2026-10-01", to: "2026-11-01" },
    ]) {
      const r = parseRecordRange(input, now);
      expect(r.invalid).toBe(true);
      expect(r.range.from).toBe("2026-12-07");
    }
    expect(parseRecordRange({ from: "2026-10-01", to: "2026-10-31" }, now).invalid).toBe(false);
  });
});

describe("addDays, quickRanges", () => {
  it("월·연 경계를 넘음", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("최근 7일은 오늘 포함, 이번 달은 1일부터", () => {
    const [today, week, month] = quickRanges(at("2026-12-06T15:30:00Z"));
    expect(today).toMatchObject({ from: "2026-12-07", to: "2026-12-07" });
    expect(week).toMatchObject({ from: "2026-12-01", to: "2026-12-07" });
    expect(month).toMatchObject({ from: "2026-12-01", to: "2026-12-07" });
  });
});
