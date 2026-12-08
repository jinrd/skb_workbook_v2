import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { BackLink, PageHeader } from "@/components/ui/page-header";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireClassAccess } from "@/lib/authz";
import { getClassDetail } from "@/lib/classes";
import { listImportCandidates, listRoster } from "@/lib/students";
import { formatKstDate } from "@/lib/time";
import { FormNotice, ResetOnLeave } from "../../class-form-fields";
import { ClassTabs } from "../class-tabs";
import { AddStudentCard, RosterList } from "./roster";

export const metadata: Metadata = {
  title: "반 학생 | SKB 실습 기록",
};

export default function ClassStudentsPage({
  params,
}: PageProps<"/teacher/dashboard/classes/[classId]/students">) {
  return (
    <div className="flex max-w-2xl flex-col gap-2">
      <BackLink href="/teacher/dashboard/classes">반 목록</BackLink>
      <Suspense fallback={<StudentsSkeleton />}>
        <StudentsContent params={params} />
      </Suspense>
    </div>
  );
}

/**
 * 관리자와 그 반 담당 강사가 봅니다(다른 강사는 404). 명단 관리도 둘 다 합니다(2026-12-06 결정).
 * 강사는 수업 중 휴대폰으로 PIN을 다시 정해 주는 일이 많아, 모바일도 같은 흐름(줄 아래 펼침)입니다.
 */
async function StudentsContent({
  params,
}: {
  params: Promise<{ classId: string }>;
}) {
  const { classId } = await params;
  const session = await requireClassAccess(classId);
  const [detail, roster, candidates] = await Promise.all([
    getClassDetail(classId),
    listRoster(classId),
    listImportCandidates(session, classId),
  ]);
  if (!detail) notFound();
  // 보관된 반은 읽기 전용입니다(permissions.md).
  const editable = detail.archivedAt === null;
  // 명단이 바뀌면(추가·빼기) 펼친 줄과 입력 칸을 처음 상태로 되돌립니다(ui.md: key).
  const rosterKey = roster.map((s) => s.studentId).join(",");

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={detail.name}
        description={roster.length > 0 ? `학생 ${roster.length}명` : detail.description}
      />
      <ClassTabs classId={classId} />

      {detail.archivedAt && (
        <FormNotice>
          {formatKstDate(detail.archivedAt)}에 보관된 반입니다. 명단은 볼 수 있지만 고칠 수 없습니다.
        </FormNotice>
      )}

      <div className="flex flex-col gap-6">
        {roster.length === 0 ? (
          <EmptyState
            title="아직 학생이 없습니다"
            description={
              editable
                ? "학생을 등록하면 반 QR로 들어와 실습을 제출할 수 있습니다. 아래에서 이름과 PIN을 넣으세요."
                : "이 반에 등록된 학생이 없습니다."
            }
          />
        ) : (
          // 떠났다가 돌아와도 펼친 PIN 칸이 남지 않게 합니다(ui.md: PIN 입력은 비움).
          <ResetOnLeave>
            <RosterList key={rosterKey} classId={classId} students={roster} editable={editable} />
          </ResetOnLeave>
        )}

        {editable && (
          <AddStudentCard key={rosterKey} classId={classId} candidates={candidates} />
        )}
      </div>
    </div>
  );
}

function StudentsSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-5 w-24" />
      </div>
      <Skeleton className="h-11 w-40" />
      <div className="flex flex-col gap-6">
        <Skeleton className="h-[200px] rounded-xl" />
        <Skeleton className="h-[220px] rounded-xl" />
      </div>
    </LoadingRegion>
  );
}
