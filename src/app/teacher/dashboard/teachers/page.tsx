import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/authz";
import { listStaff, type StaffListItem } from "@/lib/staff";
import { formatKstDate } from "@/lib/time";

export const metadata: Metadata = {
  title: "강사 | SKB 실습 기록",
};

export default function TeachersPage() {
  return (
    <div className="flex max-w-4xl flex-col gap-6">
      {/* 페이지 머리도 권한 확인 뒤에 그립니다. 강사에게는 이 화면이 있다는 것도 보이지 않게 합니다. */}
      <Suspense fallback={<TeacherListSkeleton />}>
        <TeacherList />
      </Suspense>
    </div>
  );
}

function AddTeacherButton() {
  return (
    <Link href="/teacher/dashboard/teachers/new" className="btn-primary">
      <Plus aria-hidden className="size-4" />
      강사 추가
    </Link>
  );
}

/** 관리자만 봅니다(강사는 404). 원장 계정도 함께 보여 주지만 여기서는 바꿀 수 없습니다. */
async function TeacherList() {
  await requireAdmin();
  const staff = await listStaff();
  const teachers = staff.filter((s) => s.role === "user");
  const suspendedCount = teachers.filter((t) => t.suspended).length;

  return (
    <>
      <PageHeader
        title="강사"
        description={
          teachers.length === 0
            ? "강사 계정을 만들고 정지하거나 비밀번호를 다시 정합니다."
            : suspendedCount > 0
              ? `강사 ${teachers.length}명, 그중 정지 ${suspendedCount}명`
              : `강사 ${teachers.length}명`
        }
        // 비어 있을 때는 빈 상태 안의 버튼 하나만 둡니다(주요 버튼은 화면에 하나).
        actions={teachers.length > 0 && <AddTeacherButton />}
      />

      {/* 원장 계정만 있으면 목록 대신 빈 상태를 보여 줍니다. */}
      {teachers.length === 0 ? (
        <EmptyState
          title="아직 강사 계정이 없습니다"
          description="강사 계정을 만들면 반의 담당 강사로 지정할 수 있습니다."
          action={<AddTeacherButton />}
        />
      ) : (
        <>
          <StaffTable staff={staff} />
          <StaffCards staff={staff} />
        </>
      )}
    </>
  );
}

/** 상태 문구. 색만으로 알리지 않고 글자로 씁니다. */
function StatusText({ item }: { item: StaffListItem }) {
  if (item.role === "admin") return <span className="text-muted">원장</span>;
  if (item.suspended)
    return <span className="font-medium text-danger">정지됨</span>;
  return <span className="text-secondary-foreground">사용 중</span>;
}

function classCountText(item: StaffListItem): string {
  if (item.role === "admin") return "모든 반";
  return item.activeClassCount === 0 ? "없음" : `${item.activeClassCount}개 반`;
}

/** PC: 표. 행 어디를 눌러도 상세로 갑니다(이름 링크를 행 전체로 늘림). */
function StaffTable({ staff }: { staff: StaffListItem[] }) {
  return (
    <div className="panel hidden overflow-hidden md:block">
      <table className="w-full table-fixed text-left text-sm">
        <thead className="border-b bg-secondary/60 text-xs font-medium text-muted">
          <tr>
            <th scope="col" className="w-[40%] px-4 py-3 font-medium">이름</th>
            <th scope="col" className="w-[18%] px-4 py-3 font-medium">담당 반</th>
            <th scope="col" className="w-[16%] px-4 py-3 font-medium">상태</th>
            <th scope="col" className="px-4 py-3 font-medium">추가한 날</th>
            <th scope="col" className="w-12 px-4 py-3">
              <span className="sr-only">이동</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {staff.map((item) => (
            <tr
              key={item.userId}
              className="relative transition-colors hover:bg-secondary"
            >
              <td className="px-4 py-3">
                <Link
                  href={`/teacher/dashboard/teachers/${item.userId}`}
                  className="block truncate text-base font-medium after:absolute after:inset-0"
                >
                  {item.name}
                </Link>
                <p className="truncate text-sm text-muted">{item.username}</p>
              </td>
              <td className="whitespace-nowrap px-4 py-3 tabular-nums text-secondary-foreground">
                {classCountText(item)}
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                <StatusText item={item} />
              </td>
              <td className="whitespace-nowrap px-4 py-3 tabular-nums text-secondary-foreground">
                {formatKstDate(item.createdAt)}
              </td>
              <td className="px-4 py-3 text-muted">
                <ChevronRight aria-hidden className="size-4" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** 모바일: 같은 정보를 카드 세로 목록으로. 추가한 날은 상세에서 봅니다. */
function StaffCards({ staff }: { staff: StaffListItem[] }) {
  return (
    <ul className="flex flex-col gap-3 md:hidden">
      {staff.map((item) => (
        <li key={item.userId}>
          <Link
            href={`/teacher/dashboard/teachers/${item.userId}`}
            className="panel flex items-center gap-3 p-4 transition-colors active:bg-secondary"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex min-w-0 items-baseline justify-between gap-3">
                <p className="truncate text-base font-semibold">{item.name}</p>
                <span className="shrink-0 text-sm">
                  <StatusText item={item} />
                </span>
              </div>
              <div className="flex min-w-0 gap-3 text-sm">
                <span className="truncate text-muted">{item.username}</span>
                <span className="shrink-0 text-secondary-foreground tabular-nums">
                  담당 {classCountText(item)}
                </span>
              </div>
            </div>
            <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function TeacherListSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        {/* 권한 확인 전이라 제목도 그리지 않습니다(강사에게 화면이 있다는 것을 알리지 않음). */}
        <Skeleton className="h-8 w-20" />
        <Skeleton className="h-5 w-24" />
      </div>
      <div className="flex flex-col gap-3 md:hidden">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-[78px] rounded-xl" />
        ))}
      </div>
      <div className="panel hidden divide-y md:block">
        <div className="h-10" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex h-[69px] items-center gap-8 px-4">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-4 w-24" />
          </div>
        ))}
      </div>
    </LoadingRegion>
  );
}
