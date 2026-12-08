import { describe, expect, it } from "vitest";
import { durationSchema, formatDuration, memoSchema } from "./submission-schemas";

const d = (hours: string, minutes: string, seconds: string) => ({ hours, minutes, seconds });

describe("durationSchema(완성 시간)", () => {
  it("시·분·초 → 초, 일부 칸만 써도 됨", () => {
    expect(durationSchema.parse(d("", "25", "40"))).toBe(1540);
    expect(durationSchema.parse(d("1", "", ""))).toBe(3600);
    expect(durationSchema.parse(d("", "", "45"))).toBe(45);
    expect(durationSchema.parse(d("12", "0", "0"))).toBe(43200);
  });

  it("기본값 없음: 모두 비면 오류, 0초·범위 밖·숫자 아님도 오류", () => {
    for (const v of [
      d("", "", ""),
      d("0", "0", "0"),
      d("12", "0", "1"),
      d("13", "", ""),
      d("", "60", ""),
      d("", "", "60"),
      d("", "1.5", ""),
      d("-1", "", ""),
    ]) {
      expect(durationSchema.safeParse(v).success).toBe(false);
    }
  });
});

describe("memoSchema", () => {
  it("빈 메모는 null, 500자까지", () => {
    expect(memoSchema.parse("   ")).toBeNull();
    expect(memoSchema.parse(" 커트 각도 연습\r\n ")).toBe("커트 각도 연습");
    expect(memoSchema.safeParse("가".repeat(501)).success).toBe(false);
  });
});

describe("formatDuration", () => {
  it("초를 시·분·초 글자로", () => {
    expect(formatDuration(1540)).toBe("25분 40초");
    expect(formatDuration(3600)).toBe("1시간");
    expect(formatDuration(3725)).toBe("1시간 2분 5초");
    expect(formatDuration(45)).toBe("45초");
  });
});
