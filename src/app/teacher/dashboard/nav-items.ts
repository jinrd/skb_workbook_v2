import type { Route } from "next";
import type { StaffRole } from "@/lib/roles";

/** 아이콘 이름. 서버에서 클라이언트로 넘길 수 있게 문자열로 두고, staff-nav.tsx에서 아이콘으로 바꿉니다. */
export type NavIcon = "today" | "classes" | "staff" | "history" | "updates" | "students";

export type NavItem = {
  href: Route;
  label: string;
  icon: NavIcon;
  /** true면 주소가 정확히 같을 때만 선택 표시합니다. 하위 화면을 품는 홈에 씁니다. */
  exact?: boolean;
  /**
   * true면 관리자에게만 메뉴를 보여 줍니다. 접근 차단은 각 화면의 requireAdmin()이 합니다.
   * PC 사이드바에서는 "관리" 제목 아래에 묶어 보여 줍니다.
   */
  adminOnly?: boolean;
};

/** 강사 화면 메뉴. 화면을 만들 때마다 여기에 추가합니다. */
export const navItems: NavItem[] = [
  { href: "/teacher/dashboard", label: "오늘 수업", icon: "today", exact: true },
  { href: "/teacher/dashboard/classes", label: "반", icon: "classes" },
  { href: "/teacher/dashboard/updates", label: "업데이트", icon: "updates" },
  {
    href: "/teacher/dashboard/students",
    label: "학생",
    icon: "students",
    adminOnly: true,
  },
  {
    href: "/teacher/dashboard/teachers",
    label: "강사",
    icon: "staff",
    adminOnly: true,
  },
  {
    href: "/teacher/dashboard/audit-logs",
    label: "변경 기록",
    icon: "history",
    adminOnly: true,
  },
];

export function visibleNavItems(role: StaffRole): NavItem[] {
  return navItems.filter((item) => !item.adminOnly || role === "admin");
}

export function isActiveNavItem(item: NavItem, pathname: string): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}
