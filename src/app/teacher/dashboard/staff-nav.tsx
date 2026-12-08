"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  CalendarCheck,
  GraduationCap,
  History,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import { isActiveNavItem, type NavIcon, type NavItem } from "./nav-items";

type NavProps = {
  items: NavItem[];
  /** 메뉴 주소별 새 글 수 같은 표시. 0이거나 없으면 보이지 않습니다. */
  badges?: Record<string, number>;
};

function Badge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground">
      <span aria-hidden>{count > 99 ? "99+" : count}</span>
      <span className="sr-only">새 글 {count}개</span>
    </span>
  );
}

const ICONS: Record<NavIcon, LucideIcon> = {
  today: CalendarCheck,
  classes: Users,
  staff: UserCog,
  history: History,
  updates: Bell,
  students: GraduationCap,
};

/**
 * PC 화면 왼쪽 세로 메뉴. 현재 위치는 옅은 주색 바탕으로 표시합니다.
 * 관리자 전용 메뉴는 "관리" 제목 아래에 따로 묶습니다(design-guide.md 5장).
 */
export function SidebarNav({ items, badges }: NavProps) {
  const main = items.filter((item) => !item.adminOnly);
  const admin = items.filter((item) => item.adminOnly);

  return (
    <nav aria-label="강사 메뉴" className="flex flex-col gap-6">
      <SidebarLinks items={main} badges={badges} />
      {admin.length > 0 && (
        <div className="flex flex-col gap-1">
          <p id="nav-admin" className="px-3 pb-1 text-xs font-medium text-muted">
            관리
          </p>
          <SidebarLinks items={admin} badges={badges} labelledBy="nav-admin" />
        </div>
      )}
    </nav>
  );
}

function SidebarLinks({
  items,
  badges,
  labelledBy,
}: NavProps & { labelledBy?: string }) {
  const pathname = usePathname();

  return (
    <ul aria-labelledby={labelledBy} className="flex flex-col gap-1">
      {items.map((item) => {
        const active = isActiveNavItem(item, pathname);
        const Icon = ICONS[item.icon];
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
                active
                  ? "bg-primary-soft text-primary"
                  : "text-secondary-foreground hover:bg-secondary hover:text-foreground"
              }`}
            >
              <Icon aria-hidden className="size-[18px] shrink-0" />
              {item.label}
              <Badge count={badges?.[item.href] ?? 0} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** 모바일 화면 아래 탭. 아이콘 위, 글자 아래. 메뉴 개수만큼 같은 너비로 나눕니다. */
export function BottomTabs({ items, badges }: NavProps) {
  const pathname = usePathname();

  return (
    <nav aria-label="강사 메뉴" className="grid auto-cols-fr grid-flow-col">
      {items.map((item) => {
        const active = isActiveNavItem(item, pathname);
        const Icon = ICONS[item.icon];
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-xs font-medium ${
              active ? "text-primary" : "text-muted"
            }`}
          >
            <span className="relative">
              <Icon aria-hidden className="size-5" />
              {(badges?.[item.href] ?? 0) > 0 && (
                <>
                  <span aria-hidden className="absolute -right-1 -top-0.5 size-2 rounded-full bg-primary" />
                  <span className="sr-only">새 글 {badges?.[item.href]}개</span>
                </>
              )}
            </span>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
