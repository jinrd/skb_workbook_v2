import { toKstParts } from "./time";

/**
 * 출석 1년 보관 정리 규칙(순수 함수, 2026-12-08 사용자 결정, data-safety.md).
 * 매월 1일 0시(KST)에 "1년 지난 달"의 출석을 Excel로 백업한 뒤 지웁니다.
 * 예) 2027-02-01에 2026-01 출석(수업 시작이 그 달인 것). 그래서 출석은 최소 1년, 최대 1년 1개월 남습니다.
 * 달은 출석 Excel·화면과 같이 수업 시작 시각의 KST 달입니다.
 */

/** 예약 작업 cron(KST). 매월 1일 0시 */
export const ATTENDANCE_CLEANUP_CRON = "0 0 1 * *";

export type YearMonth = { year: number; month: number };

const index = ({ year, month }: YearMonth) => year * 12 + (month - 1);

/** 지금(KST) 정리할 수 있는 가장 최근 달 = 현재 달 − 13개월 */
export function attendanceCleanupTargetMonth(now: Date): YearMonth {
  const p = toKstParts(now);
  const i = p.year * 12 + (p.month - 1) - 13;
  return { year: Math.floor(i / 12), month: (i % 12) + 1 };
}

/** 이 달이 지금 정리할 수 있는 달인지(1년이 안 지난 출석을 지우지 않게) */
export function isCleanableMonth(target: YearMonth, now: Date): boolean {
  const ok =
    Number.isInteger(target.year) && target.year >= 2000 && Number.isInteger(target.month) && target.month >= 1 && target.month <= 12;
  return ok && index(target) <= index(attendanceCleanupTargetMonth(now));
}

/** `YYYY-MM` 표기 */
export function monthKey({ year, month }: YearMonth): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

/** 백업 파일 이름. 같은 이름이 있으면 만든 시각(KST)을 붙인 이름을 씁니다. */
export function attendanceBackupFileNames(target: YearMonth, now: Date): { name: string; fallbackName: string } {
  const p = toKstParts(now);
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${p.year}${pad(p.month)}${pad(p.day)}-${pad(p.hour)}${pad(p.minute)}${pad(p.second)}`;
  const key = monthKey(target);
  return { name: `출석기록_백업_${key}.xlsx`, fallbackName: `출석기록_백업_${key}_${stamp}.xlsx` };
}
