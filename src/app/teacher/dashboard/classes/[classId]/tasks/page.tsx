import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { BackLink, PageHeader } from "@/components/ui/page-header";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireClassAccess } from "@/lib/authz";
import { getClassDetail } from "@/lib/classes";
import { listTasks } from "@/lib/practice-tasks";
import { formatKstDate } from "@/lib/time";
import { FormNotice, ResetOnLeave } from "../../class-form-fields";
import { ClassTabs } from "../class-tabs";
import { ActiveTaskList, AddTaskCard, HiddenTaskList } from "./task-list";

export const metadata: Metadata = {
  title: "반 과제 | SKB 실습 기록",
};

export default function ClassTasksPage({
  params,
}: PageProps<"/teacher/dashboard/classes/[classId]/tasks">) {
  return (
    <div className="flex max-w-2xl flex-col gap-2">
      <BackLink href="/teacher/dashboard/classes">반 목록</BackLink>
      <Suspense fallback={<TasksSkeleton />}>
        <TasksContent params={params} />
      </Suspense>
    </div>
  );
}

/**
 * 관리자와 그 반 담당 강사가 보고 고칩니다(다른 강사는 404, 2026-12-06 결정).
 * 주로 수업 전에 PC에서 정리하지만, 모바일도 같은 흐름에 배치만 세로로 쌓습니다.
 */
async function TasksContent({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  await requireClassAccess(classId);
  const [detail, tasks] = await Promise.all([getClassDetail(classId), listTasks(classId)]);
  if (!detail) notFound();
  // 보관된 반은 읽기 전용입니다(permissions.md).
  const editable = detail.archivedAt === null;
  // 과제가 바뀌면(추가·이름·숨기기) 펼친 칸과 입력을 처음 상태로 되돌립니다(ui.md: key).
  const listKey = [...tasks.active, ...tasks.hidden].map((t) => `${t.id}:${t.name}`).join(",");

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={detail.name}
        description={
          tasks.active.length > 0 ? `연습 과제 ${tasks.active.length}개` : detail.description
        }
      />
      <ClassTabs classId={classId} />

      {detail.archivedAt && (
        <FormNotice>
          {formatKstDate(detail.archivedAt)}에 보관된 반입니다. 과제는 볼 수 있지만 고칠 수 없습니다.
        </FormNotice>
      )}

      <div className="flex flex-col gap-6">
        {tasks.active.length === 0 ? (
          <EmptyState
            title="아직 연습 과제가 없습니다"
            description={
              editable
                ? "과제가 있어야 학생이 실습을 제출할 수 있습니다. 아래에서 과제를 추가하세요."
                : "이 반에는 보이는 연습 과제가 없습니다."
            }
          />
        ) : (
          <ResetOnLeave>
            <ActiveTaskList
              key={listKey}
              classId={classId}
              tasks={tasks.active}
              editable={editable}
            />
          </ResetOnLeave>
        )}

        {editable && <AddTaskCard key={listKey} classId={classId} />}

        {tasks.hidden.length > 0 && (
          <HiddenTaskList classId={classId} tasks={tasks.hidden} editable={editable} />
        )}
      </div>
    </div>
  );
}

function TasksSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-5 w-24" />
      </div>
      <Skeleton className="h-11 w-56" />
      <div className="flex flex-col gap-6">
        <Skeleton className="h-[200px] rounded-xl" />
        <Skeleton className="h-[160px] rounded-xl" />
      </div>
    </LoadingRegion>
  );
}
