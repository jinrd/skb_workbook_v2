import { z } from "zod";
import { toKstParts } from "./time";

/**
 * 변경 기록(감사 로그) 필터. 화면 주소(?month=2026-12&classId=…)와 나중의 내보내기가 같은 스키마를 씁니다.
 * 잘못된 값은 오류 화면 대신 기본값(이번 달, 전체 반)으로 되돌립니다.
 */
export const auditFilterSchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional()
    .catch(undefined),
  classId: z.string().trim().min(1).max(64).optional().catch(undefined),
});

export type AuditFilter = {
  year: number;
  /** 1~12 (KST) */
  month: number;
  classId: string | null;
};

/** 주소 값 하나만 꺼냅니다. 같은 이름이 여러 번 오면 첫 값을 씁니다. */
function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** 주소 검색 값을 필터로 바꿉니다. 월이 없거나 잘못됐으면 now가 속한 KST 달입니다. */
export function parseAuditFilter(
  searchParams: Record<string, string | string[] | undefined>,
  now: Date,
): AuditFilter {
  const parsed = auditFilterSchema.parse({
    month: first(searchParams.month),
    classId: first(searchParams.classId),
  });
  const current = toKstParts(now);
  const [year, month] = parsed.month
    ? parsed.month.split("-").map(Number)
    : [current.year, current.month];
  return { year, month, classId: parsed.classId ?? null };
}

/** 몇 달 앞뒤로 옮긴 연·월. 12월 + 1 → 다음 해 1월 */
export function shiftMonth(
  year: number,
  month: number,
  delta: number,
): { year: number; month: number } {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** 주소에 쓰는 월 문자열 `YYYY-MM` */
export function monthParam(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}
