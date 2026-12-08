import { describe, expect, it } from "vitest";
import { addScheduleSchema } from "./schedule-schemas";

describe("addScheduleSchema", () => {
  it("요일은 숫자로, 겹친 요일은 한 번만, 시각은 분으로", () => {
    expect(
      addScheduleSchema.parse({
        weekdays: ["3", "1", "3"],
        startTime: "19:00",
        endTime: "21:00",
      }),
    ).toEqual({ weekdays: [1, 3], startTime: 1140, endTime: 1260 });
  });

  it("요일을 고르지 않으면 요일 칸 오류", () => {
    const result = addScheduleSchema.safeParse({ weekdays: [], startTime: "19:00", endTime: "21:00" });
    expect(result.error?.issues[0].path).toEqual(["weekdays"]);
  });

  it("없는 요일 값은 거부", () => {
    expect(
      addScheduleSchema.safeParse({ weekdays: ["7"], startTime: "19:00", endTime: "21:00" }).success,
    ).toBe(false);
  });

  it("종료가 시작보다 이르거나 같으면 종료 칸 오류(자정 넘는 수업 불가)", () => {
    for (const [startTime, endTime] of [["21:00", "19:00"], ["19:00", "19:00"], ["23:00", "01:00"]]) {
      const result = addScheduleSchema.safeParse({ weekdays: ["1"], startTime, endTime });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0].path).toEqual(["endTime"]);
    }
  });

  it("24:00 종료는 허용, 24:00 시작은 거부", () => {
    expect(addScheduleSchema.safeParse({ weekdays: ["0"], startTime: "23:00", endTime: "24:00" }).success).toBe(true);
    expect(addScheduleSchema.safeParse({ weekdays: ["0"], startTime: "24:00", endTime: "24:00" }).success).toBe(false);
  });

  it("형식이 틀린 시각은 그 칸 오류", () => {
    const result = addScheduleSchema.safeParse({ weekdays: ["1"], startTime: "7pm", endTime: "21:00" });
    expect(result.error?.issues[0].path).toEqual(["startTime"]);
  });
});
