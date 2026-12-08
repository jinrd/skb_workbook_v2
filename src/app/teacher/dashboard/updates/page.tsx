import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Pencil, Plus } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireStaff } from "@/lib/authz";
import { UPDATE_TARGETS, UPDATE_TYPES } from "@/lib/update-schemas";
import { countUnreadUpdates, listUpdates, type UpdateRow } from "@/lib/updates";
import { MarkUpdatesRead } from "./mark-read";

export const metadata: Metadata = { title: "업데이트 | SKB 실습 기록" };

export default function UpdatesPage() {
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeader title="업데이트" description="서비스가 바뀐 내용을 알려 드립니다." />
      <Suspense fallback={<UpdatesSkeleton />}>
        <UpdatesContent />
      </Suspense>
    </div>
  );
}

async function UpdatesContent() {
  const session = await requireStaff();
  await connection();
  const [rows, unread] = await Promise.all([listUpdates(), countUnreadUpdates(session.userId)]);
  const isAdmin = session.role === "admin";

  return (
    <>
      <MarkUpdatesRead hasUnread={unread > 0} />
      {isAdmin && (
        <div>
          <Link href="/teacher/dashboard/updates/new" className="btn-primary">
            <Plus aria-hidden className="size-4" />새 글 쓰기
          </Link>
        </div>
      )}
      {rows.length === 0 ? (
        <EmptyState
          title="아직 올라온 업데이트가 없습니다"
          description="서비스가 바뀌면 여기에 변경 내용이 올라옵니다."
        />
      ) : (
        <ul className="flex flex-col gap-4">
          {rows.map((row) => (
            <UpdateCard key={row.id} row={row} isAdmin={isAdmin} />
          ))}
        </ul>
      )}
    </>
  );
}

function UpdateCard({ row, isAdmin }: { row: UpdateRow; isAdmin: boolean }) {
  const typeLabel = UPDATE_TYPES[row.changeType as keyof typeof UPDATE_TYPES] ?? row.changeType;
  const target = row.targetPage
    ? (UPDATE_TARGETS[row.targetPage as keyof typeof UPDATE_TARGETS] ?? row.targetPage)
    : "전체 서비스";

  return (
    <li className="panel flex flex-col gap-3 p-4 md:p-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
        <span className="font-semibold text-primary">{typeLabel}</span>
        <span>{row.appliedOn} 적용</span>
        {row.version && <span>v{row.version}</span>}
        <span>{target}</span>
      </div>
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-semibold">{row.title}</h2>
        {isAdmin && (
          <Link
            href={`/teacher/dashboard/updates/${row.id}/edit`}
            className="btn-secondary shrink-0"
            aria-label={`${row.title} 고치기`}
          >
            <Pencil aria-hidden className="size-4" />
            고치기
          </Link>
        )}
      </div>
      {/* 일반 텍스트: React가 글자를 이스케이프하고, 줄바꿈만 유지합니다. */}
      <p className="whitespace-pre-wrap text-sm leading-relaxed">{row.body}</p>
      {row.authorName && <p className="text-xs text-muted">{row.authorName}</p>}
    </li>
  );
}

function UpdatesSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-4">
      <Skeleton className="h-40 rounded-xl" />
      <Skeleton className="h-40 rounded-xl" />
    </LoadingRegion>
  );
}
