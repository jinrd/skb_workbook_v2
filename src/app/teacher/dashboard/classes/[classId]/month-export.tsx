import { Download } from "lucide-react";
import { recentMonths } from "@/lib/export-filters";

/**
 * 반 기록·출석 탭의 "월간 Excel" 칸(서버 컴포넌트, plans/export-spec.md).
 * 파일 내려받기라 일반 GET 폼으로 Route Handler에 보냅니다. 권한은 Route Handler가 다시 확인합니다.
 */
export function MonthExport({
  action,
  classId,
  defaultMonth,
  now,
  help,
  className = "",
}: {
  action: "/api/exports/submissions" | "/api/exports/attendance";
  classId: string;
  /** "YYYY-MM" */
  defaultMonth: string;
  now: Date;
  help: string;
  /** 부모가 flex 세로 배치일 때 순서를 바꾸는 데 씁니다. */
  className?: string;
}) {
  return (
    <section aria-labelledby="export-title" className={`panel flex flex-col gap-3 p-4 ${className}`}>
      <h2 id="export-title" className="text-base font-semibold">
        월간 Excel
      </h2>
      <form action={action} method="get" className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="classId" value={classId} />
        <label className="field-label min-w-44 flex-1">
          달
          <select name="month" defaultValue={defaultMonth} className="field-input">
            {recentMonths(now).map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn-secondary">
          <Download aria-hidden className="size-4" />
          Excel 내려받기
        </button>
      </form>
      <p className="field-help">{help}</p>
    </section>
  );
}
