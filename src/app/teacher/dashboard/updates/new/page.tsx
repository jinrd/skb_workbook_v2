import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { BackLink, PageHeader } from "@/components/ui/page-header";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/authz";
import { formatKstDate } from "@/lib/time";
import { createUpdateAction } from "../actions";
import { UpdateForm } from "../update-form";

export const metadata: Metadata = { title: "업데이트 글 쓰기 | SKB 실습 기록" };

export default function NewUpdatePage() {
  return (
    <div className="flex max-w-2xl flex-col gap-2">
      <BackLink href="/teacher/dashboard/updates">업데이트</BackLink>
      <Suspense
        fallback={
          <LoadingRegion className="flex flex-col gap-8">
            <Skeleton className="h-8 w-40" />
            <Skeleton className="h-[360px] rounded-xl" />
          </LoadingRegion>
        }
      >
        <NewUpdateContent />
      </Suspense>
    </div>
  );
}

/** 강사에게는 404입니다. 적용일 기본값 "오늘"은 요청 시각의 KST 날짜입니다. */
async function NewUpdateContent() {
  await requireAdmin();
  await connection();
  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="업데이트 글 쓰기" />
      <UpdateForm
        action={createUpdateAction}
        defaults={{ title: "", body: "", changeType: "", version: "", appliedOn: formatKstDate(new Date()), targetPage: "" }}
        submitLabel="게시"
        pendingLabel="게시하는 중…"
      />
    </div>
  );
}
