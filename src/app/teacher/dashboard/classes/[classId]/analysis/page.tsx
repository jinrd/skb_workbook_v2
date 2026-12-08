import type { Metadata } from "next";
import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { BackLink, PageHeader } from "@/components/ui/page-header";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireClassAccess } from "@/lib/authz";
import { getClassDetail } from "@/lib/classes";
import {
  buildClassTrend,
  DEFAULT_TREND_MONTHS,
  parseTrendMonths,
  TREND_MONTH_OPTIONS,
  trendRange,
  type TrendMonths,
} from "@/lib/duration-trend";
import { listTasks } from "@/lib/practice-tasks";
import { listClassDurations } from "@/lib/submission-records";
import { formatKstDate } from "@/lib/time";
import { FormNotice } from "../../class-form-fields";
import { ClassTabs } from "../class-tabs";
import { ClassTrendList } from "./class-trend-list";

export const metadata: Metadata = {
  title: "반 분석 | SKB 실습 기록",
};

export default function ClassAnalysisPage({
  params,
  searchParams,
}: PageProps<"/teacher/dashboard/classes/[classId]/analysis">) {
  return (
    <div className="flex max-w-4xl flex-col gap-2">
      <BackLink href="/teacher/dashboard/classes">반 목록</BackLink>
      <Suspense fallback={<AnalysisSkeleton />}>
        <AnalysisContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/**
 * 반 분석(2026-12-08). 과제 하나를 골라 반 학생들의 완성 시간 추이를 한눈에 봅니다.
 * 관리자와 그 반 담당 강사만 봅니다(다른 강사는 404). 보관된 반도 봅니다. 반에서 뺀 학생의 기록도 보입니다.
 * 강사가 사무실 PC에서 반 전체를 훑고, 수업 중에는 휴대폰으로 잠깐 봅니다. 구조는 같고 배치만 다릅니다.
 */
async function AnalysisContent({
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
  const query = await searchParams;
  const [detail, taskList] = await Promise.all([getClassDetail(classId), listTasks(classId)]);
  if (!detail) notFound();

  const tasks = [...taskList.active, ...taskList.hidden];
  // 이 반의 과제가 아니면 첫 과제로 봅니다(다른 반 과제 id로 조회되지 않음).
  const rawTask = Array.isArray(query.taskId) ? query.taskId[0] : query.taskId;
  const task = tasks.find((t) => t.id === rawTask) ?? tasks[0] ?? null;
  const months = parseTrendMonths(query.trend);
  const range = trendRange(months, now);
  const rows = task ? await listClassDurations(classId, task.id, range) : [];
  const trend = buildClassTrend(rows);

  const base = `/teacher/dashboard/classes/${classId}/analysis`;
  const href = (m: TrendMonths) =>
    `${base}?taskId=${task?.id ?? ""}${m === DEFAULT_TREND_MONTHS ? "" : `&trend=${m}`}` as Route;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={detail.name} description={detail.description} />
      <ClassTabs classId={classId} />

      {detail.archivedAt && (
        <FormNotice>{formatKstDate(detail.archivedAt)}에 보관된 반입니다. 기록은 그대로 볼 수 있습니다.</FormNotice>
      )}

      {!task ? (
        <EmptyState
          title="연습 과제가 없습니다"
          description="과제 탭에서 과제를 추가하면 학생별 완성 시간 추이를 볼 수 있습니다."
        />
      ) : (
        <>
          <form
            action={base}
            // 고른 값이 바뀌면 새로 그립니다(cacheComponents, ui.md).
            key={`${task.id}-${months}`}
            className="flex flex-wrap items-end gap-2"
            aria-label="분석 조건"
          >
            <label className="field-label min-w-48 flex-1">
              과제
              <select name="taskId" defaultValue={task.id} className="field-input">
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                    {t.hiddenAt ? " (숨김)" : ""}
                  </option>
                ))}
              </select>
            </label>
            {months !== DEFAULT_TREND_MONTHS && <input type="hidden" name="trend" value={months} />}
            <button type="submit" className="btn-secondary">
              보기
            </button>
          </form>

          <section aria-labelledby="analysis-title" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
              <div className="flex flex-col gap-1">
                <h2 id="analysis-title" className="text-xl font-semibold">
                  학생별 완성 시간 추이
                </h2>
                <p className="text-sm text-muted">
                  연습한 순서대로, 아래로 갈수록 빠릅니다. 모든 학생이 같은 세로 눈금이라 서로 견줄 수 있습니다.
                </p>
              </div>
              <nav aria-label="추이 기간" className="flex gap-2">
                {TREND_MONTH_OPTIONS.map((m) => (
                  <Link
                    key={m}
                    href={href(m)}
                    aria-current={m === months ? "true" : undefined}
                    className="btn-secondary whitespace-nowrap aria-[current]:border-primary aria-[current]:text-primary"
                  >
                    최근 {m}개월
                  </Link>
                ))}
              </nav>
            </div>

            {trend.rows.length === 0 ? (
              <EmptyState
                title={`최근 ${months}개월에 이 과제를 연습한 기록이 없습니다`}
                description="기간을 늘리거나 다른 과제를 골라 보세요."
              />
            ) : (
              <>
                <p className="text-sm text-muted tabular-nums">학생 {trend.rows.length}명</p>
                <ClassTrendList trend={trend} />
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function AnalysisSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-5 w-24" />
      </div>
      <Skeleton className="h-11 w-72" />
      <Skeleton className="h-11 w-full" />
      <Skeleton className="h-[320px] rounded-xl" />
    </LoadingRegion>
  );
}
