import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { BackLink, PageHeader } from "@/components/ui/page-header";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireClassAccess } from "@/lib/authz";
import { getClassDetail } from "@/lib/classes";
import { parseRecordRange } from "@/lib/record-filters";
import { listClassRecords } from "@/lib/submission-records";
import { formatKstDate } from "@/lib/time";
import { FormNotice } from "../../class-form-fields";
import { ClassTabs } from "../class-tabs";
import { MonthExport } from "../month-export";
import { RangePicker } from "../range-picker";
import { StudentRecordList } from "./record-list";

export const metadata: Metadata = {
  title: "반 기록 | SKB 실습 기록",
};

export default function ClassRecordsPage({
  params,
  searchParams,
}: PageProps<"/teacher/dashboard/classes/[classId]/records">) {
  return (
    <div className="flex max-w-4xl flex-col gap-2">
      <BackLink href="/teacher/dashboard/classes">반 목록</BackLink>
      <Suspense fallback={<RecordsSkeleton />}>
        <RecordsContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/**
 * 반의 제출 기록(2026-12-06). 관리자와 그 반 담당 강사가 봅니다(다른 강사는 404). 보관된 반도 봅니다.
 * 기간(KST 날짜, 끝 날 포함, 최대 31일)을 골라 학생별로 묶어 보여 줍니다.
 * 강사는 수업 중 휴대폰으로 방금 올라온 사진을, 사무실 PC에서 기간을 훑어봅니다. 구조는 같고 배치만 다릅니다.
 */
async function RecordsContent({
  params,
  searchParams,
}: {
  params: Promise<{ classId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { classId } = await params;
  await requireClassAccess(classId);
  await connection();
  const now = new Date();
  const { range, invalid } = parseRecordRange(await searchParams, now);
  const [detail, records] = await Promise.all([getClassDetail(classId), listClassRecords(classId, range)]);
  if (!detail) notFound();

  const submissionCount = records.reduce((n, s) => n + s.submissions.length, 0);
  const base = `/teacher/dashboard/classes/${classId}/records`;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={detail.name} description={detail.description} />
      <ClassTabs classId={classId} />

      {detail.archivedAt && (
        <FormNotice>{formatKstDate(detail.archivedAt)}에 보관된 반입니다. 기록은 그대로 볼 수 있습니다.</FormNotice>
      )}

      <RangePicker base={base} range={range} invalid={invalid} now={now} noun="기록" />

      <MonthExport
        action="/api/exports/submissions"
        classId={classId}
        defaultMonth={range.from.slice(0, 7)}
        now={now}
        className="order-last md:order-none"
        help="그 달의 요약, 학생·과제별 완성 시간, 제출 기록이 시트로 나뉘어 들어갑니다."
      />

      {records.length === 0 ? (
        <EmptyState
          title="이 기간에 제출한 기록이 없습니다"
          description="학생이 반 QR로 입장해 연습을 제출하면 여기에 학생별로 모입니다."
        />
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted tabular-nums">
            학생 {records.length}명, 제출 {submissionCount}건
          </p>
          <StudentRecordList classId={classId} records={records} showDate={range.days > 1} />
        </div>
      )}
    </div>
  );
}

function RecordsSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-5 w-24" />
      </div>
      <Skeleton className="h-11 w-72" />
      <Skeleton className="h-[140px] rounded-xl" />
      <Skeleton className="h-[240px] rounded-xl" />
    </LoadingRegion>
  );
}
