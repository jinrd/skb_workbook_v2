import { z } from "zod";

/** 연습 제출 입력 검증(순수). 화면과 서버가 같은 규칙을 씁니다. */

export const MEMO_MAX = 500;
export const MAX_HOURS = 12;
/** 휴대폰에서 줄일 때 긴 변 길이와 JPEG 품질(2026-12-06 결정) */
export const PHOTO_LONG_EDGE = 2048;
export const PHOTO_JPEG_QUALITY = 0.85;
/** 목록용 썸네일: 긴 변 400px JPEG(2026-12-06 결정). 서버는 긴 변 THUMB_MAX_EDGE·THUMB_MAX_BYTES까지 받습니다. */
export const PHOTO_THUMB_EDGE = 400;
export const PHOTO_THUMB_QUALITY = 0.8;
export const THUMB_MAX_EDGE = 512;
export const THUMB_MAX_BYTES = 512 * 1024;

const intText = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,3}$/, message)
    .transform(Number)
    .pipe(z.number().int().min(min, message).max(max, message));

/**
 * 완성 시간: 과제를 한 번 끝내는 데 걸린 시간(짧을수록 좋음, 2026-12-06 사용자 확인).
 * 시·분·초 세 칸 → 초. 기본값이 없어 모두 비면 오류입니다. 빈 칸은 0으로 봅니다.
 */
export const durationSchema = z
  .object({
    hours: z.string().trim(),
    minutes: z.string().trim(),
    seconds: z.string().trim(),
  })
  .transform((v, ctx) => {
    if (v.hours === "" && v.minutes === "" && v.seconds === "") {
      ctx.addIssue({ code: "custom", message: "완성 시간을 입력하세요." });
      return z.NEVER;
    }
    const parts = [
      intText(0, MAX_HOURS, `시간은 0~${MAX_HOURS}로 입력하세요.`).safeParse(v.hours || "0"),
      intText(0, 59, "분은 0~59로 입력하세요.").safeParse(v.minutes || "0"),
      intText(0, 59, "초는 0~59로 입력하세요.").safeParse(v.seconds || "0"),
    ];
    const failed = parts.find((p) => !p.success);
    if (failed && !failed.success) {
      ctx.addIssue({ code: "custom", message: failed.error.issues[0].message });
      return z.NEVER;
    }
    const [h, m, sec] = parts.map((p) => (p.success ? p.data : 0));
    const total = h * 3600 + m * 60 + sec;
    if (total < 1 || total > MAX_HOURS * 3600) {
      ctx.addIssue({ code: "custom", message: `완성 시간은 1초부터 ${MAX_HOURS}시간까지입니다.` });
      return z.NEVER;
    }
    return total;
  });

export const memoSchema = z
  .string()
  .transform((s) => s.replace(/\r\n/g, "\n").trim())
  .pipe(z.string().max(MEMO_MAX, `메모는 ${MEMO_MAX}자까지 쓸 수 있습니다.`))
  .transform((s) => (s === "" ? null : s));

/** 초를 글자로: 1540 → "25분 40초", 3600 → "1시간", 45 → "45초" */
export function formatDuration(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const sec = totalSeconds % 60;
  const out = [h && `${h}시간`, m && `${m}분`, sec && `${sec}초`].filter(Boolean);
  return out.length > 0 ? out.join(" ") : "0초";
}
