import type { Metadata } from "next";
import { Suspense } from "react";
import { BackLink, PageHeader } from "@/components/ui/page-header";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/authz";
import { CreateClassForm } from "./create-class-form";

export const metadata: Metadata = {
  title: "반 만들기 | SKB 실습 기록",
};

export default function NewClassPage() {
  return (
    <div className="flex max-w-2xl flex-col gap-2">
      <BackLink href="/teacher/dashboard/classes">반 목록</BackLink>
      <Suspense
        fallback={
          <LoadingRegion className="flex flex-col gap-8">
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-[262px] rounded-xl" />
            <Skeleton className="h-[230px] rounded-xl" />
          </LoadingRegion>
        }
      >
        <AdminOnlyContent />
      </Suspense>
    </div>
  );
}

/** 강사에게는 404를 보여 주므로, 제목까지 관리자 확인 뒤에 그립니다. */
async function AdminOnlyContent() {
  await requireAdmin();

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="반 만들기" />
      <CreateClassForm />
    </div>
  );
}
