import { z } from "zod";
import { kstMidnight, toKstParts } from "./time";

/**
 * 반 기록 화면의 기간 필터(순수). 화면과 나중의 Excel·PDF가 같은 스키마를 씁니다(tech-stack.md).
 * 날짜는 KST 달력 날짜 "YYYY-MM-DD"이고, 끝 날을 포함합니다.
 */

/** 한 번에 볼 수 있는 가장 긴 기간(일). 사진 썸네일을 한 화면에 너무 많이 불러오지 않게 한 달로 묶습니다. */
export const RECORD_MAX_DAYS = 31;

const dateText = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const [y, m, d] = s.split("-").map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  });

export type RecordRange = {
  from: string;
  to: string;
  /** [from 00:00 KST, to 다음 날 00:00 KST) */
  start: Date;
  end: Date;
  days: number;
};

/** Date → KST 달력 날짜 "YYYY-MM-DD" */
export function kstDateText(date: Date): string {
  const p = toKstParts(date);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

function midnightOf(text: string): Date {
  const [y, m, d] = text.split("-").map(Number);
  return kstMidnight(y, m, d);
}

/** KST 날짜에 일수를 더합니다. */
export function addDays(text: string, days: number): string {
  const [y, m, d] = text.split("-").map(Number);
  return kstDateText(kstMidnight(y, m, d + days));
}

function rangeOf(from: string, to: string): RecordRange {
  const start = midnightOf(from);
  const end = midnightOf(addDays(to, 1));
  return { from, to, start, end, days: Math.round((end.getTime() - start.getTime()) / 86_400_000) };
}

/**
 * 주소의 from·to를 읽습니다. 비었거나 잘못됐으면 오늘 하루로 돌리고 invalid를 true로 둡니다.
 * from만 있으면 그날 하루, from > to면 서로 바꾸지 않고 잘못된 값으로 봅니다.
 */
export function parseRecordRange(
  input: { from?: string | string[]; to?: string | string[] },
  now: Date,
): { range: RecordRange; invalid: boolean } {
  const today = kstDateText(now);
  const pick = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
  const fromRaw = pick(input.from);
  const toRaw = pick(input.to);
  if (fromRaw === undefined && toRaw === undefined) return { range: rangeOf(today, today), invalid: false };

  const from = dateText.safeParse(fromRaw ?? toRaw);
  const to = dateText.safeParse(toRaw ?? fromRaw);
  if (!from.success || !to.success || from.data > to.data) {
    return { range: rangeOf(today, today), invalid: true };
  }
  const range = rangeOf(from.data, to.data);
  if (range.days > RECORD_MAX_DAYS) return { range: rangeOf(today, today), invalid: true };
  return { range, invalid: false };
}

/** 빠른 기간: 오늘, 최근 7일(오늘 포함), 이번 달(1일~오늘) */
export function quickRanges(now: Date): { label: string; from: string; to: string }[] {
  const today = kstDateText(now);
  return [
    { label: "오늘", from: today, to: today },
    { label: "최근 7일", from: addDays(today, -6), to: today },
    { label: "이번 달", from: `${today.slice(0, 8)}01`, to: today },
  ];
}
