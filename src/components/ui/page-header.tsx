import type { Route } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";

/**
 * 페이지 머리: 제목 + (선택) 한 줄 설명 + 오른쪽 행동 버튼.
 * 모든 화면이 같은 구조를 씁니다(design-guide.md 2장).
 * 모바일에서도 버튼은 제목 오른쪽에 둡니다. 공간이 모자라면 아래로 내려갑니다.
 */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
    </div>
  );
}

/**
 * 상위 화면으로 돌아가는 링크. 데이터 없이 그릴 수 있으면 Suspense 밖에 둡니다.
 * <Link>처럼 제네릭으로 받아야 `/classes/${id}` 같은 주소도 typedRoutes 검사를 통과합니다.
 */
export function BackLink<T extends string>({
  href,
  children,
}: {
  href: Route<T>;
  children: ReactNode;
}) {
  return (
    <Link href={href} className="link-back">
      <ChevronLeft aria-hidden className="size-4" />
      {children}
    </Link>
  );
}
