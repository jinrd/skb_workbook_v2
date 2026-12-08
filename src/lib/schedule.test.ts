import { describe, expect, it } from "vitest";
import {
  findNextWindow,
  findSubmitWindow,
  formatMinute,
  parseMinute,
  slotsOverlap,
  sortSlots,
  summarizeSlots,
} from "./schedule";

/** KST 시각 → Date. 테스트는 일부러 KST가 아닌 시간대에서 돕니다(package.json). */
const kst = (iso: string) => new Date(`${iso}+09:00`);

const settings = { preEntryMinutes: 10, gracePeriodMinutes: 30 };
// 2026-12-07은 월요일(KST)
const monEvening = { weekday: 1, startMinute: 19 * 60, endMinute: 21 * 60 };

describe("parseMinute / formatMinute", () => {
  it("HH:mm ↔ 분", () => {
    expect(parseMinute("19:00")).toBe(1140);
    expect(parseMinute("00:00")).toBe(0);
    expect(parseMinute("24:00")).toBe(1440);
    expect(formatMinute(1140)).toBe("19:00");
    expect(formatMinute(1440)).toBe("24:00");
    expect(formatMinute(5)).toBe("00:05");
  });

  it("형식이 틀리면 null", () => {
    for (const text of ["", "9:00", "24:01", "25:00", "12:60", "12-00", "abc"]) {
      expect(parseMinute(text)).toBeNull();
    }
  });
});

describe("slotsOverlap", () => {
  it("같은 요일에서 겹치면 true, 맞닿기만 하면 false", () => {
    const a = { weekday: 6, startMinute: 600, endMinute: 720 };
    expect(slotsOverlap(a, { weekday: 6, startMinute: 700, endMinute: 800 })).toBe(true);
    expect(slotsOverlap(a, { weekday: 6, startMinute: 540, endMinute: 900 })).toBe(true);
    expect(slotsOverlap(a, { weekday: 6, startMinute: 720, endMinute: 840 })).toBe(false);
    expect(slotsOverlap(a, { weekday: 0, startMinute: 600, endMinute: 720 })).toBe(false);
  });
});

describe("sortSlots / summarizeSlots", () => {
  it("월요일부터, 같은 시간대 요일을 묶음", () => {
    const slots = [
      { weekday: 0, startMinute: 600, endMinute: 720 },
      { weekday: 3, startMinute: 1140, endMinute: 1260 },
      { weekday: 1, startMinute: 1140, endMinute: 1260 },
      { weekday: 6, startMinute: 600, endMinute: 720 },
    ];
    expect(sortSlots(slots).map((s) => s.weekday)).toEqual([1, 3, 6, 0]);
    expect(summarizeSlots(slots)).toBe("월·수 19:00–21:00, 토·일 10:00–12:00");
    expect(summarizeSlots([])).toBe("");
  });
});

describe("findSubmitWindow (KST)", () => {
  it("시작 10분 전부터 종료 30분 뒤 직전까지 열림", () => {
    expect(findSubmitWindow([monEvening], settings, kst("2026-12-07T18:49:59"))).toBeNull();
    expect(findSubmitWindow([monEvening], settings, kst("2026-12-07T18:50:00"))).not.toBeNull();
    expect(findSubmitWindow([monEvening], settings, kst("2026-12-07T21:29:59"))).not.toBeNull();
    expect(findSubmitWindow([monEvening], settings, kst("2026-12-07T21:30:00"))).toBeNull();
  });

  it("창의 시각은 KST로 계산한 UTC 시각", () => {
    const window = findSubmitWindow([monEvening], settings, kst("2026-12-07T20:00:00"));
    expect(window?.classStart.toISOString()).toBe("2026-12-07T10:00:00.000Z");
    expect(window?.closesAt.toISOString()).toBe("2026-12-07T12:30:00.000Z");
  });

  it("요일은 UTC가 아니라 KST 날짜로 정함(KST 월 08:00 = UTC 일 23:00)", () => {
    const monMorning = { weekday: 1, startMinute: 8 * 60, endMinute: 9 * 60 };
    expect(findSubmitWindow([monMorning], settings, kst("2026-12-07T08:00:00"))).not.toBeNull();
    const sunMorning = { weekday: 0, startMinute: 8 * 60, endMinute: 9 * 60 };
    expect(findSubmitWindow([sunMorning], settings, kst("2026-12-07T08:00:00"))).toBeNull();
  });

  it("입장 허용이 전날로 넘어감: 월 00:05 수업은 일 23:55부터", () => {
    const early = { weekday: 1, startMinute: 5, endMinute: 60 };
    const window = findSubmitWindow([early], settings, kst("2026-12-06T23:56:00"));
    expect(window?.classStart.toISOString()).toBe("2026-12-06T15:05:00.000Z");
    expect(findSubmitWindow([early], settings, kst("2026-12-06T23:54:00"))).toBeNull();
  });

  it("제출 유예가 다음 날로 넘어감: 일 23:00–24:00 수업은 월 00:30 직전까지", () => {
    const late = { weekday: 0, startMinute: 23 * 60, endMinute: 1440 };
    expect(findSubmitWindow([late], settings, kst("2026-12-07T00:29:00"))?.slot).toBe(late);
    expect(findSubmitWindow([late], settings, kst("2026-12-07T00:30:00"))).toBeNull();
  });

  it("월말·연말 경계: 2026-12-31(목) 23:50 수업의 유예가 2027-01-01로", () => {
    const thuLate = { weekday: 4, startMinute: 23 * 60 + 30, endMinute: 23 * 60 + 50 };
    const window = findSubmitWindow([thuLate], settings, kst("2027-01-01T00:10:00"));
    expect(window?.classStart.toISOString()).toBe("2026-12-31T14:30:00.000Z");
  });

  it("창이 겹치면 시작이 이른 수업", () => {
    const first = { weekday: 6, startMinute: 600, endMinute: 720 };
    const second = { weekday: 6, startMinute: 720, endMinute: 840 };
    // 2026-12-12 토 11:55: first(유예 중)와 second(입장 허용 중) 둘 다 열림
    expect(findSubmitWindow([second, first], settings, kst("2026-12-12T11:55:00"))?.slot).toBe(first);
  });

  it("시간표가 없으면 null", () => {
    expect(findSubmitWindow([], settings, kst("2026-12-07T20:00:00"))).toBeNull();
  });
});

describe("findNextWindow (KST)", () => {
  it("같은 날 아직 열리지 않은 수업", () => {
    const next = findNextWindow([monEvening], settings, kst("2026-12-07T10:00:00"));
    expect(next?.opensAt.toISOString()).toBe("2026-12-07T09:50:00.000Z"); // 18:50 KST
  });

  it("이미 열린 창은 다음이 아님: 월 19:30이면 다음 주 월요일", () => {
    const next = findNextWindow([monEvening], settings, kst("2026-12-07T19:30:00"));
    expect(next?.classStart.toISOString()).toBe("2026-12-14T10:00:00.000Z");
  });

  it("일요일 밤 → 월요일(주 경계), 요일은 KST 기준", () => {
    const next = findNextWindow([monEvening], settings, kst("2026-12-06T23:00:00"));
    expect(next?.classStart.toISOString()).toBe("2026-12-07T10:00:00.000Z");
  });

  it("월 00:05 수업은 일 23:55에 열리므로 일 23:50 기준 다음 창", () => {
    const early = { weekday: 1, startMinute: 5, endMinute: 60 };
    const next = findNextWindow([early], settings, kst("2026-12-06T23:50:00"));
    expect(next?.opensAt.toISOString()).toBe("2026-12-06T14:55:00.000Z");
  });

  it("가장 빨리 열리는 수업, 시간표가 없으면 null", () => {
    const wed = { weekday: 3, startMinute: 10 * 60, endMinute: 12 * 60 };
    const next = findNextWindow([wed, monEvening], settings, kst("2026-12-08T12:00:00"));
    expect(next?.slot).toBe(wed);
    expect(findNextWindow([], settings, kst("2026-12-08T12:00:00"))).toBeNull();
  });
});
