/**
 * 한국 시간(Asia/Seoul) 기준 날짜·시간 유틸리티.
 *
 * 서버나 브라우저의 로컬 시간대에 의존하지 않습니다.
 * 한국은 일광 절약 시간이 없어 UTC+9 고정 오프셋으로 계산합니다.
 * DB에는 UTC 시각(timestamptz)을 저장하고, 날짜 경계는 여기 함수로만 계산합니다.
 */

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

export type KstParts = {
  year: number;
  /** 1~12 */
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** 0(일)~6(토) */
  weekday: number;
};

const pad = (n: number) => String(n).padStart(2, "0");

/** UTC 시각을 KST 기준 연·월·일·시·분·초로 나눕니다. */
export function toKstParts(date: Date): KstParts {
  const shifted = new Date(date.getTime() + KST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
    weekday: shifted.getUTCDay(),
  };
}

/** KST 기준 날짜 문자열 `YYYY-MM-DD` */
export function formatKstDate(date: Date): string {
  const p = toKstParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** KST 기준 날짜·시간 문자열 `YYYY-MM-DD HH:mm:ss` */
export function formatKstDateTime(date: Date): string {
  const p = toKstParts(date);
  return `${formatKstDate(date)} ${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}`;
}

/** KST 기준 시각 `HH:mm` */
export function formatKstTime(date: Date): string {
  const p = toKstParts(date);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

/** KST 기준 "12월 7일 (월) 18:50"처럼 화면에 보여 줄 날짜·시각 */
export function formatKstDayTime(date: Date): string {
  const p = toKstParts(date);
  const weekday = ["일", "월", "화", "수", "목", "금", "토"][p.weekday];
  return `${p.month}월 ${p.day}일 (${weekday}) ${formatKstTime(date)}`;
}

/** KST 기준 ISO 8601 문자열 `YYYY-MM-DDTHH:mm:ss.sss+09:00` (로그용) */
export function formatKstIso(date: Date): string {
  const shifted = new Date(date.getTime() + KST_OFFSET_MS);
  return shifted.toISOString().replace("Z", "+09:00");
}

/** KST 기준 해당 날짜 00:00을 UTC 시각으로 돌려줍니다. month는 1~12, 범위를 넘으면 다음 달·해로 넘어갑니다. */
export function kstMidnight(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day) - KST_OFFSET_MS);
}

/** 시각이 속한 KST 날짜의 [시작, 다음 날 시작) 범위 */
export function kstDayRange(date: Date): { start: Date; end: Date } {
  const p = toKstParts(date);
  return {
    start: kstMidnight(p.year, p.month, p.day),
    end: kstMidnight(p.year, p.month, p.day + 1),
  };
}

/** KST 기준 해당 월의 [1일 00:00, 다음 달 1일 00:00) 범위. month는 1~12. */
export function kstMonthRange(year: number, month: number): { start: Date; end: Date } {
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError(`month는 1~12여야 합니다: ${month}`);
  }
  return {
    start: kstMidnight(year, month, 1),
    end: kstMidnight(year, month + 1, 1),
  };
}

/** KST 기준 해당 연도의 [1월 1일 00:00, 다음 해 1월 1일 00:00) 범위 */
export function kstYearRange(year: number): { start: Date; end: Date } {
  return { start: kstMidnight(year, 1, 1), end: kstMidnight(year + 1, 1, 1) };
}
