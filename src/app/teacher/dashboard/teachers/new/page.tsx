import type { Metadata } from "next";
import { Suspense } from "react";
import { BackLink, PageHeader } from "@/components/ui/page-header";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/authz";
import { CreateTeacherForm } from "./create-teacher-form";

export const metadata: Metadata = {
  title: "강사 추가 | SKB 실습 기록",
};

export default function NewTeacherPage() {
  return (
    <div className="flex max-w-2xl flex-col gap-2">
      <BackLink href="/teacher/dashboard/teachers">강사 목록</BackLink>
      <Suspense
        fallback={
          <LoadingRegion className="flex flex-col gap-8">
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-[330px] rounded-xl" />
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
      <PageHeader title="강사 추가" />
      <CreateTeacherForm />
    </div>
  );
}
