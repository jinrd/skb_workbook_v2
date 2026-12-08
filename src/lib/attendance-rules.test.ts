import { describe, expect, it } from "vitest";
import { effectiveExit, formatStay, staySeconds } from "./attendance-rules";

// 시각은 모두 KST(+09:00)로 적습니다. 테스트는 KST가 아닌 시간대에서 돕니다.
const kst = (text: string) => new Date(`${text}+09:00`);

describe("effectiveExit", () => {
  // 19:00~21:00 수업, 제출 유예 10분 → 마감 21:10
  const row = {
    entryAt: kst("2026-12-08T18:55:00"),
    closesAt: kst("2026-12-08T21:10:00"),
    exitAt: null,
    exitSource: null,
  };

  it("마감 전이고 퇴실하지 않았으면 수업 중", () => {
    expect(effectiveExit(row, kst("2026-12-08T21:09:59"))).toEqual({ status: "in_class" });
  });

  it("마감 시각이 되면 마감 시각에 자동 퇴실한 것으로 본다", () => {
    expect(effectiveExit(row, kst("2026-12-08T21:10:00"))).toEqual({
      status: "exited",
      exitAt: kst("2026-12-08T21:10:00"),
      source: "auto",
    });
  });

  it("밤 10시 작업이 돌기 전 다음 날 새벽에 봐도 퇴실 시각은 마감 시각", () => {
    const result = effectiveExit(row, kst("2026-12-09T00:30:00"));
    expect(result).toEqual({ status: "exited", exitAt: kst("2026-12-08T21:10:00"), source: "auto" });
  });

  it("직접 퇴실이 있으면 그 시각과 방식을 그대로 쓴다", () => {
    const exited = { ...row, exitAt: kst("2026-12-08T20:40:00"), exitSource: "manual" };
    expect(effectiveExit(exited, kst("2026-12-08T20:41:00"))).toEqual({
      status: "exited",
      exitAt: kst("2026-12-08T20:40:00"),
      source: "manual",
    });
  });
});

describe("staySeconds / formatStay", () => {
  it("자정을 넘는 수업도 머문 시간을 바로 센다", () => {
    const seconds = staySeconds(kst("2026-12-08T23:50:00"), kst("2026-12-09T01:15:00"));
    expect(seconds).toBe(85 * 60);
    expect(formatStay(seconds)).toBe("1시간 25분");
  });

  it("퇴실이 입실보다 앞서면 0", () => {
    expect(staySeconds(kst("2026-12-08T19:00:00"), kst("2026-12-08T18:00:00"))).toBe(0);
  });

  it("짧은 시간 표시", () => {
    expect(formatStay(59)).toBe("1분 미만");
    expect(formatStay(40 * 60)).toBe("40분");
    expect(formatStay(2 * 3600)).toBe("2시간");
  });
});
