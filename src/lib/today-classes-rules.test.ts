import { describe, expect, it } from "vitest";
import type { ScheduleSlot } from "./schedule";
import { compareToday, statusAt, todayWindows } from "./today-classes-rules";

// 시각은 KST(+09:00)로 적습니다. 테스트는 KST가 아닌 시간대에서 돕니다.
const kst = (text: string) => new Date(`${text}+09:00`);
const settings = { preEntryMinutes: 10, gracePeriodMinutes: 10 };
// 2026-12-08은 화요일(2)
const tue19: ScheduleSlot = { weekday: 2, startMinute: 19 * 60, endMinute: 21 * 60 };

describe("statusAt", () => {
  const w = todayWindows([tue19], settings, kst("2026-12-08T12:00:00"))[0];
  it("경계 시각은 다음 단계로 넘어간다", () => {
    expect(statusAt(w, kst("2026-12-08T18:49:59"))).toBe("before");
    expect(statusAt(w, kst("2026-12-08T18:50:00"))).toBe("open");
    expect(statusAt(w, kst("2026-12-08T19:00:00"))).toBe("running");
    expect(statusAt(w, kst("2026-12-08T21:00:00"))).toBe("grace");
    expect(statusAt(w, kst("2026-12-08T21:10:00"))).toBe("ended");
  });
});

describe("todayWindows", () => {
  it("오늘 요일의 수업만, 시작순으로", () => {
    const slots: ScheduleSlot[] = [
      tue19,
      { weekday: 2, startMinute: 9 * 60, endMinute: 11 * 60 },
      { weekday: 3, startMinute: 9 * 60, endMinute: 11 * 60 },
    ];
    const r = todayWindows(slots, settings, kst("2026-12-08T12:00:00"));
    expect(r.map((w) => w.slot.startMinute)).toEqual([540, 1140]);
    expect(r.map((w) => w.status)).toEqual(["ended", "before"]);
  });
  it("자정을 넘은 어제 수업이 제출 마감 전이면 포함, 마감이 지났으면 제외", () => {
    const mon2330: ScheduleSlot = { weekday: 1, startMinute: 23 * 60, endMinute: 24 * 60 };
    // 화요일 00:05 = 월요일 수업 종료(24:00) 5분 뒤, 유예 10분 안
    const during = todayWindows([mon2330], settings, kst("2026-12-08T00:05:00"));
    expect(during).toHaveLength(1);
    expect(during[0].status).toBe("grace");
    expect(todayWindows([mon2330], settings, kst("2026-12-08T00:10:00"))).toHaveLength(0);
  });
  it("UTC로는 전날이어도 KST 날짜로 오늘을 정한다", () => {
    // 2026-12-07T15:30Z = KST 12-08 00:30(화)
    const r = todayWindows([{ weekday: 2, startMinute: 60, endMinute: 120 }], settings, new Date("2026-12-07T15:30:00Z"));
    expect(r).toHaveLength(1);
    expect(r[0].status).toBe("before");
  });
  it("시간표가 없으면 빈 목록", () => {
    expect(todayWindows([], settings, kst("2026-12-08T12:00:00"))).toEqual([]);
  });
});

describe("compareToday", () => {
  it("진행 중 → 시작 전 → 끝남, 같은 단계는 시작순", () => {
    const a = { status: "ended" as const, classStart: kst("2026-12-08T09:00:00") };
    const b = { status: "before" as const, classStart: kst("2026-12-08T19:00:00") };
    const c = { status: "running" as const, classStart: kst("2026-12-08T14:00:00") };
    const d = { status: "before" as const, classStart: kst("2026-12-08T17:00:00") };
    expect([a, b, c, d].sort(compareToday)).toEqual([c, d, b, a]);
  });
});
