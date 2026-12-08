import Link from "next/link";
import { Suspense } from "react";
import { requireStaff } from "@/lib/authz";
import { countUnreadUpdates } from "@/lib/updates";
import { visibleNavItems } from "./nav-items";
import { SignOutButton } from "./sign-out-button";
import { BottomTabs, SidebarNav } from "./staff-nav";

export default function DashboardLayout({
  children,
}: LayoutProps<"/teacher/dashboard">) {
  return (
    <div className="flex flex-1">
      {/* PC: 왼쪽 사이드바 */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-6 border-r bg-card p-4 md:flex">
        <Link href="/teacher/dashboard" className="px-3 text-base font-semibold tracking-tight">
          SKB 실습 기록
        </Link>
        <Suspense fallback={null}>
          <SidebarContent />
        </Suspense>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* 모바일: 상단 헤더 */}
        <header className="sticky top-0 z-10 flex min-h-14 items-center justify-between gap-3 border-b bg-card px-4 md:hidden">
          <Link
            href="/teacher/dashboard"
            className="inline-flex min-h-11 items-center text-base font-semibold tracking-tight"
          >
            SKB 실습 기록
          </Link>
          <Suspense fallback={null}>
            <MobileAccount />
          </Suspense>
        </header>

        <main className="flex-1 p-4 pb-20 md:p-8">{children}</main>

        {/* 모바일: 하단 탭 */}
        <div className="fixed inset-x-0 bottom-0 z-10 border-t bg-card md:hidden">
          <Suspense fallback={null}>
            <MobileTabs />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
/** 세션을 읽는 부분은 요청할 때만 그릴 수 있어서 각각 Suspense 안에 둡니다. */
async function SidebarContent() {
  const staff = await requireStaff();

  return (
    <>
      <div className="flex-1">
        <SidebarNav items={visibleNavItems(staff.role)} badges={await navBadges(staff.userId)} />
      </div>
      <div className="flex flex-col gap-3 border-t pt-4">
        <div className="px-3">
          <p className="text-sm font-semibold">{staff.name}</p>
          <p className="text-xs text-muted">
            {staff.role === "admin" ? "원장" : "강사"}
          </p>
        </div>
        <SignOutButton />
      </div>
    </>
  );
}

async function MobileAccount() {
  const staff = await requireStaff();

  return (
    <div className="flex items-center gap-3">
      <span className="text-sm font-semibold">{staff.name}</span>
      <SignOutButton variant="text" />
    </div>
  );
}

async function MobileTabs() {
  const staff = await requireStaff();
  return <BottomTabs items={visibleNavItems(staff.role)} badges={await navBadges(staff.userId)} />;
}

/** 메뉴 옆 표시. 지금은 업데이트 게시판의 새 글 수뿐입니다. */
async function navBadges(userId: string): Promise<Record<string, number>> {
  return { "/teacher/dashboard/updates": await countUnreadUpdates(userId) };
}
