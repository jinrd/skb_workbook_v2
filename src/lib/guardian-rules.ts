import { effectiveExit, type AttendanceTimes, type EffectiveExit } from "./attendance-rules";
import { kstDayRange, kstMidnight, toKstParts } from "./time";

/**
 * 보호자 화면 규칙(순수 함수, 2026-12-08). 화면과 테스트가 같이 씁니다.
 * - "오늘"은 KST 하루입니다.
 * - "최근 30일"은 오늘을 포함한 KST 날짜 30개입니다(오늘 - 29일 00:00 ~ 내일 00:00). 시각 롤링이 아니라
 *   날짜로 끊어 "오늘 상태"와 같은 기준이 되게 합니다(v1은 둘이 달랐음).
 */

export const GUARDIAN_DAYS = 30;

/** 최근 30일의 [시작, 끝) 범위. 입실 시각(entryAt)이 이 안에 있으면 보입니다. */
export function guardianRange(now: Date): { start: Date; end: Date } {
  const p = toKstParts(now);
  return {
    start: kstMidnight(p.year, p.month, p.day - (GUARDIAN_DAYS - 1)),
    end: kstDayRange(now).end,
  };
}

/** 링크 주소에 쓰는 토큰이 이 길이·글자인지(256비트 base64url = 43자). 아니면 DB를 찾지 않습니다. */
export const GUARDIAN_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export type TodayStatus =
  /** 퇴실하지 않은 수업이 있음 */
  | "in_class"
  /** 오늘 입실했고 모두 퇴실함 */
  | "done"
  | "none";

export type GuardianRecord = AttendanceTimes & { exit: EffectiveExit };

export function withExit<T extends AttendanceTimes>(row: T, now: Date): T & { exit: EffectiveExit } {
  return { ...row, exit: effectiveExit(row, now) };
}

/** 오늘(KST) 입실한 기록으로 상태를 정합니다. */
export function todayStatus(records: { entryAt: Date; exit: EffectiveExit }[], now: Date): TodayStatus {
  const { start, end } = kstDayRange(now);
  const today = records.filter((r) => r.entryAt >= start && r.entryAt < end);
  if (today.length === 0) return "none";
  return today.some((r) => r.exit.status === "in_class") ? "in_class" : "done";
}
