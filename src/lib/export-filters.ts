import { z } from "zod";
import { kstMonthRange, toKstParts } from "./time";

/**
 * 내보내기(Excel·PDF)의 월 필터(순수). 화면의 월 선택과 Route Handler가 같은 스키마를 씁니다.
 * 값은 KST 달력의 "YYYY-MM"입니다(plans/export-spec.md).
 */

/** 고를 수 있는 달 수(이번 달 포함). 기록은 최대 2년 남습니다(data-safety.md). */
export const EXPORT_MONTH_OPTIONS = 24;

export type ExportMonth = { key: string; year: number; month: number; label: string; start: Date; end: Date };

export const exportMonthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "달을 다시 고르세요.")
  .transform((key): ExportMonth => {
    const [year, month] = key.split("-").map(Number);
    return { key, year, month, label: `${year}년 ${month}월`, ...kstMonthRange(year, month) };
  });

/**
 * 월간 Excel 주소의 조건(2026-12-08). 반 하나(`classId`) 또는 전체 반(`scope=all`, 관리자만) 중 하나만 받습니다.
 * 결과의 classId가 null이면 전체 반입니다. 권한(관리자인지, 그 반을 볼 수 있는지)은 Route Handler가 확인합니다.
 */
export const monthlyExportQuerySchema = z
  .object({
    classId: z.uuid().optional(),
    scope: z.literal("all").optional(),
    month: exportMonthSchema,
  })
  .refine((v) => (v.classId === undefined) !== (v.scope === undefined), "반 하나 또는 전체 반 중 하나를 고르세요.")
  .transform((v) => ({ classId: v.classId ?? null, month: v.month }));

/** "YYYY-MM" */
export function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

/** 이번 달(KST)부터 거꾸로 EXPORT_MONTH_OPTIONS개 */
export function recentMonths(now: Date): { key: string; label: string }[] {
  const p = toKstParts(now);
  return Array.from({ length: EXPORT_MONTH_OPTIONS }, (_, i) => {
    const index = p.year * 12 + (p.month - 1) - i;
    const year = Math.floor(index / 12);
    const month = (index % 12) + 1;
    return { key: monthKey(year, month), label: `${year}년 ${month}월` };
  });
}
