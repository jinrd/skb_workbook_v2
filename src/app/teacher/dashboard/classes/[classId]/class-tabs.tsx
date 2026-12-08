"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * 반 안의 탭(design-guide.md 5장: 반 중심 계층, 두 번째 탭 기능이 생길 때 붙임).
 * 기록·분석·출석·학생·과제·설정 여섯 개입니다.
 * 링크라서 주소로 공유·뒤로 가기가 됩니다.
 */
export function ClassTabs({ classId }: { classId: string }) {
  const pathname = usePathname();
  const base = `/teacher/dashboard/classes/${classId}`;
  const tabs = [
    { href: `${base}/records`, label: "기록", match: (p: string) => p.startsWith(`${base}/records`) },
    {
      href: `${base}/analysis`,
      label: "분석",
      match: (p: string) => p.startsWith(`${base}/analysis`),
    },
    {
      href: `${base}/attendance`,
      label: "출석",
      match: (p: string) => p.startsWith(`${base}/attendance`),
    },
    { href: `${base}/students`, label: "학생", match: (p: string) => p.startsWith(`${base}/students`) },
    {
      href: `${base}/tasks`,
      label: "과제",
      match: (p: string) => p.startsWith(`${base}/tasks`),
    },
    { href: base, label: "설정", match: (p: string) => p === base },
  ] as const;

  return (
    <nav aria-label="반 메뉴" className="-mb-2 flex gap-2 overflow-x-auto border-b [scrollbar-width:none]">
      {tabs.map((tab) => {
        const current = tab.match(pathname);
        return (
          <Link
            key={tab.href}
            // 동적 반 주소라 typedRoutes가 문자열을 좁히지 못해 Route로 알려 줍니다.
            href={tab.href as Route}
            aria-current={current ? "page" : undefined}
            className={`-mb-px inline-flex min-h-11 shrink-0 items-center border-b-2 px-3 text-sm font-medium transition-colors ${
              current
                ? "border-primary text-primary"
                : "border-transparent text-secondary-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
