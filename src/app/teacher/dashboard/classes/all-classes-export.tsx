import { Download } from "lucide-react";
import { recentMonths } from "@/lib/export-filters";

/**
 * 반 목록 아래 "전체 반 월간 Excel"(관리자만, 2026-12-08). 서버 컴포넌트.
 * 폼 하나에 달 선택 하나, 버튼 두 개가 각자 다른 Route Handler로 보냅니다(formAction).
 * 관리자인지는 Route Handler(resolveExportScope)가 다시 확인합니다. 화면에서 숨기는 것만으로 막지 않습니다.
 */
export function AllClassesExport({ now }: { now: Date }) {
  const months = recentMonths(now);
  return (
    <section aria-labelledby="all-export-title" className="panel flex flex-col gap-3 p-4">
      <h2 id="all-export-title" className="text-base font-semibold">
        전체 반 월간 Excel
      </h2>
      <form action="/api/exports/submissions" method="get" className="grid grid-cols-2 items-end gap-3 md:flex">
        <input type="hidden" name="scope" value="all" />
        <label className="field-label col-span-2 min-w-0 md:col-auto md:min-w-44 md:flex-1">
          달
          <select name="month" defaultValue={months[0]!.key} className="field-input">
            {months.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn-secondary">
          <Download aria-hidden className="size-4" />
          제출 기록
        </button>
        <button type="submit" formAction="/api/exports/attendance" className="btn-secondary">
          <Download aria-hidden className="size-4" />
          출석
        </button>
      </form>
      <p className="field-help">보관된 반을 포함한 모든 반의 한 달 치를 파일 하나로 받습니다.</p>
    </section>
  );
}
