import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChevronRight } from "lucide-react";
import { BackLink, PageHeader } from "@/components/ui/page-header";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/authz";
import { getStaff, type StaffDetail } from "@/lib/staff";
import { formatKstDate } from "@/lib/time";
import {
  FormCard,
  FormNotice,
  ResetOnLeave,
} from "../../classes/class-form-fields";
import { PasswordCard } from "./password-card";
import { SuspendCard } from "./suspend-card";

export const metadata: Metadata = {
  title: "강사 상세 | SKB 실습 기록",
};

export default function TeacherDetailPage({
  params,
}: PageProps<"/teacher/dashboard/teachers/[userId]">) {
  return (
    <div className="flex max-w-2xl flex-col gap-2">
      <BackLink href="/teacher/dashboard/teachers">강사 목록</BackLink>
      <Suspense fallback={<TeacherDetailSkeleton />}>
        <TeacherDetailContent params={params} />
      </Suspense>
    </div>
  );
}

/** 관리자만 봅니다(강사는 404). 없는 계정도 404입니다. */
async function TeacherDetailContent({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = await params;
  await requireAdmin();
  const staff = await getStaff(userId);
  if (!staff) notFound();
  const isTeacher = staff.role === "user";

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={staff.name}
        description={`아이디 ${staff.username ?? "없음"}`}
      />

      {!isTeacher && (
        <FormNotice>
          원장 계정입니다. 모든 반에 접근하며, 이 화면에서는 바꿀 수 없습니다.
        </FormNotice>
      )}
      {staff.suspended && (
        <FormNotice>
          정지된 계정입니다. 로그인할 수 없고, 새 반의 담당으로 지정할 수
          없습니다.
        </FormNotice>
      )}

      <div className="flex flex-col gap-6">
        {isTeacher && <ClassesCard staff={staff} />}

        <p className="text-right text-xs text-muted tabular-nums">
          {formatKstDate(staff.createdAt)} 추가
        </p>

        {isTeacher && (
          // 펼친 채 떠났다가 돌아와도 접힌 상태로, 입력한 비밀번호 없이 시작합니다(ui.md).
          <ResetOnLeave>
            <PasswordCard userId={staff.userId} />
            <SuspendCard userId={staff.userId} suspended={staff.suspended} />
          </ResetOnLeave>
        )}
      </div>
    </div>
  );
}

/** 담당 반 목록. 담당 지정·해제는 반 상세에서 합니다(반이 기록의 중심). */
function ClassesCard({ staff }: { staff: StaffDetail }) {
  return (
    <FormCard
      id="teacher-classes"
      title="담당 반"
      description="담당 강사 지정과 해제는 반 화면에서 합니다."
      bodyClassName=""
    >
      {staff.classes.length === 0 ? (
        <p className="px-4 py-4 text-sm text-muted md:px-6">
          아직 담당 반이 없습니다.{" "}
          <Link
            href="/teacher/dashboard/classes"
            className="font-medium text-primary hover:underline"
          >
            반 목록
          </Link>
          에서 반을 열어 담당 강사로 지정하세요.
        </p>
      ) : (
        <ul className="divide-y">
          {staff.classes.map((item) => (
            <li key={item.id}>
              <Link
                href={`/teacher/dashboard/classes/${item.id}`}
                className="flex min-h-14 items-center justify-between gap-4 px-4 py-2 transition-colors hover:bg-secondary md:px-6"
              >
                <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                  <span className="truncate text-sm font-medium">
                    {item.name}
                  </span>
                  {item.archivedAt && (
                    <span className="text-xs text-muted">보관됨</span>
                  )}
                </span>
                <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </FormCard>
  );
}

function TeacherDetailSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-5 w-40" />
      </div>
      <div className="flex flex-col gap-6">
        <Skeleton className="h-[160px] rounded-xl" />
        <Skeleton className="h-[140px] rounded-xl" />
        <Skeleton className="h-[140px] rounded-xl" />
      </div>
    </LoadingRegion>
  );
}
