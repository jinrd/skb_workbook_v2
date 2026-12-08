import { z } from "zod";
import { parseMinute } from "./schedule";

/**
 * 시간표 추가 폼. 요일 여러 개 + 시작·종료 시각 하나 → 요일마다 한 줄씩 만듭니다.
 * 시각은 <input type="time">의 "HH:mm"(KST)입니다.
 */
const timeField = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label}을 입력하세요.`)
    .transform((value, ctx) => {
      const minute = parseMinute(value);
      if (minute === null) {
        ctx.addIssue({ code: "custom", message: `${label}을 00:00 형식으로 입력하세요.` });
        return z.NEVER;
      }
      return minute;
    });

export const addScheduleSchema = z
  .object({
    weekdays: z
      .array(z.enum(["0", "1", "2", "3", "4", "5", "6"]))
      .min(1, "요일을 하나 이상 고르세요.")
      // 같은 요일이 두 번 와도 한 번만 만듭니다.
      .transform((days) => [...new Set(days.map(Number))].sort()),
    startTime: timeField("시작 시각"),
    endTime: timeField("종료 시각"),
  })
  .refine((v) => v.startTime < 1440, {
    path: ["startTime"],
    message: "시작 시각은 24:00보다 빨라야 합니다.",
  })
  .refine((v) => v.startTime < v.endTime, {
    path: ["endTime"],
    message: "종료 시각은 시작 시각보다 늦어야 합니다. 자정을 넘는 수업은 만들 수 없습니다.",
  });

export type AddScheduleInput = z.infer<typeof addScheduleSchema>;
