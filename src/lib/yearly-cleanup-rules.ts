import { toKstParts } from "./time";

/**
 * 연간 정리 배치 규칙(순수 함수, 2026-12-06·2026-12-08 사용자 결정, data-safety.md).
 * 매년 1월 1일 0시(KST)에 2년 전 한 해의 제출에서 메모와 사진을 지웁니다. 회차별 시간은 남깁니다.
 * 예) 2025-01-01에 2023-01-01 00:00 ~ 2023-12-31 24:00(KST) 제출분.
 */

/** 예약 작업 cron(KST). 1월 1일 0시 */
export const YEARLY_CLEANUP_CRON = "0 0 1 1 *";

/** 지금(KST 연도) 정리할 연도 = 연도 − 2 */
export function cleanupTargetYear(now: Date): number {
  return toKstParts(now).year - 2;
}

/** 지금 정리할 수 있는 가장 늦은 연도인지(아직 1년도 안 지난 기록을 지우지 않게) */
export function isCleanableYear(year: number, now: Date): boolean {
  return Number.isInteger(year) && year >= 2000 && year <= cleanupTargetYear(now);
}

/** 백업 파일 이름(plans/export-spec.md 1장). 같은 이름이 있으면 만든 시각(KST)을 붙인 이름을 씁니다. */
export function backupFileNames(year: number, now: Date): { name: string; fallbackName: string } {
  const p = toKstParts(now);
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${p.year}${pad(p.month)}${pad(p.day)}-${pad(p.hour)}${pad(p.minute)}${pad(p.second)}`;
  return { name: `제출기록_백업_${year}.xlsx`, fallbackName: `제출기록_백업_${year}_${stamp}.xlsx` };
}
