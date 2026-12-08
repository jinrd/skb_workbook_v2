import { describe, expect, it } from "vitest";
import { guardianRange, GUARDIAN_TOKEN_PATTERN, todayStatus, withExit } from "./guardian-rules";

// 시각은 KST(+09:00)로 적습니다. 테스트는 KST가 아닌 시간대에서 돕니다.
const kst = (text: string) => new Date(`${text}+09:00`);

describe("guardianRange", () => {
  it("오늘 포함 30개 KST 날짜: 오늘 - 29일 00:00 ~ 내일 00:00", () => {
    const r = guardianRange(kst("2026-12-08T15:00:00"));
    expect(r.start).toEqual(kst("2026-11-09T00:00:00"));
    expect(r.end).toEqual(kst("2026-12-09T00:00:00"));
  });

  it("KST 자정 직전과 직후는 하루 차이로 범위가 옮겨 간다 (UTC로는 같은 날 15시)", () => {
    expect(guardianRange(kst("2026-12-08T23:59:59")).end).toEqual(kst("2026-12-09T00:00:00"));
    expect(guardianRange(kst("2026-12-09T00:00:00")).start).toEqual(kst("2026-11-10T00:00:00"));
  });

  it("해와 달 경계를 넘는다", () => {
    expect(guardianRange(kst("2027-01-10T09:00:00")).start).toEqual(kst("2026-12-12T00:00:00"));
  });
});

describe("todayStatus", () => {
  const base = { closesAt: kst("2026-12-08T21:10:00"), exitAt: null, exitSource: null };
  const now = kst("2026-12-08T20:00:00");

  it("오늘 기록이 없으면 none (어제 입실은 세지 않는다)", () => {
    const rows = [withExit({ ...base, entryAt: kst("2026-12-07T18:55:00"), closesAt: kst("2026-12-07T21:10:00") }, now)];
    expect(todayStatus(rows, now)).toBe("none");
  });

  it("퇴실하지 않은 오늘 기록이 있으면 in_class", () => {
    expect(todayStatus([withExit({ ...base, entryAt: kst("2026-12-08T18:55:00") }, now)], now)).toBe("in_class");
  });

  it("모두 퇴실했으면 done", () => {
    const row = withExit(
      { ...base, entryAt: kst("2026-12-08T18:55:00"), exitAt: kst("2026-12-08T19:40:00"), exitSource: "manual" },
      now,
    );
    expect(todayStatus([row], now)).toBe("done");
  });

  it("마감이 지났는데 DB에 퇴실이 없으면 자동 퇴실로 보아 done", () => {
    const late = kst("2026-12-08T21:30:00");
    expect(todayStatus([withExit({ ...base, entryAt: kst("2026-12-08T18:55:00") }, late)], late)).toBe("done");
  });

  it("KST 자정 직후 입실은 오늘, 직전 입실은 어제", () => {
    const n = kst("2026-12-09T00:30:00");
    const at = (t: string) => withExit({ ...base, entryAt: kst(t), closesAt: kst("2026-12-09T01:00:00") }, n);
    expect(todayStatus([at("2026-12-09T00:05:00")], n)).toBe("in_class");
    expect(todayStatus([at("2026-12-08T23:55:00")], n)).toBe("none");
  });
});

describe("GUARDIAN_TOKEN_PATTERN", () => {
  it("base64url 43자만 통과한다", () => {
    expect(GUARDIAN_TOKEN_PATTERN.test("a".repeat(43))).toBe(true);
    expect(GUARDIAN_TOKEN_PATTERN.test("a".repeat(42))).toBe(false);
    expect(GUARDIAN_TOKEN_PATTERN.test("a".repeat(42) + "/")).toBe(false);
  });
});
