import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink, PageHeader } from "@/components/ui/page-header";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/authz";
import { getUpdate } from "@/lib/updates";
import { editUpdateAction } from "../../actions";
import { UpdateForm } from "../../update-form";

export const metadata: Metadata = { title: "업데이트 글 고치기 | SKB 실습 기록" };

export default function EditUpdatePage({
  params,
}: PageProps<"/teacher/dashboard/updates/[updateId]/edit">) {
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
        <EditUpdateContent params={params} />
      </Suspense>
    </div>
  );
}

async function EditUpdateContent({ params }: { params: Promise<{ updateId: string }> }) {
  await requireAdmin();
  const { updateId } = await params;
  const row = await getUpdate(updateId);
  if (!row) notFound();

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="업데이트 글 고치기" />
      {/* key: 숨겨 둔 화면에 다시 와도 새 값으로 채웁니다(ui.md). */}
      <UpdateForm
        key={row.updatedAt.toISOString()}
        action={editUpdateAction.bind(null, row.id)}
        defaults={{
          title: row.title,
          body: row.body,
          changeType: row.changeType,
          version: row.version ?? "",
          appliedOn: row.appliedOn,
          targetPage: row.targetPage ?? "",
        }}
        submitLabel="저장"
        pendingLabel="저장하는 중…"
      />
    </div>
  );
}
