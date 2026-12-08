import type { ReactNode } from "react";

/**
 * 빈 상태: 여기에 무엇이 생기는지 + 다음 행동(권한 있을 때만).
 * 가운데 정렬 회색 문장 하나로 끝내지 않습니다(design-guide.md 2장).
 */
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-xl border border-dashed border-border-strong px-4 py-6 md:px-6 md:py-8">
      <div className="flex flex-col gap-1">
        <p className="text-base font-semibold">{title}</p>
        {description && <p className="text-sm text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}
