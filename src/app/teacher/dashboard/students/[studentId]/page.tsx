import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Download, FileText } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { BackLink, PageHeader } from "@/components/ui/page-header";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireStaff } from "@/lib/authz";
import { recentMonths } from "@/lib/export-filters";
import { shouldShowClass, taskLabel, taskStats } from "@/lib/student-record-view";
import { formatDuration } from "@/lib/submission-schemas";
import { parseStudentRecordFilter, studentRecordQuery, type StudentRecordFilter } from "@/lib/student-record-filters";
import {
  getStudentScope,
  listStudentDurations,
  listStudentSubmissions,
  type StudentScope,
  type StudentSubmission,
} from "@/lib/student-records";
import {
  buildTrendCharts,
  DEFAULT_TREND_MONTHS,
  parseTrendMonths,
  trendRange,
  type TrendMonths,
} from "@/lib/duration-trend";
import { canManageGuardianLink, getLinkStatus } from "@/lib/guardian";
import { formatKstDayTime } from "@/lib/time";
import { FormNotice } from "../../classes/class-form-fields";
import { DurationTrend } from "./duration-trend";
import { GuardianCard } from "./guardian-card";

export const metadata: Metadata = {
  title: "학생 기록 | SKB 실습 기록",
};

export default function StudentDetailPage({
  params,
  searchParams,
}: PageProps<"/teacher/dashboard/students/[studentId]">) {
  return (
    <div className="flex max-w-4xl flex-col gap-2">
      <BackLink href="/teacher/dashboard/classes">반 목록</BackLink>
      <Suspense fallback={<StudentSkeleton />}>
        <StudentContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/**
 * 학생 상세(2026-12-08). 학생 한 명의 월간 연습 기록을 반·과제로 걸러 봅니다.
 * 관리자는 모든 반, 강사는 담당 반에서 낸 기록만 봅니다(볼 수 있는 반이 없으면 404).
 * 강사가 사무실 PC에서 학생 한 명을 훑어보는 화면이고, 모바일은 수업 중 잠깐 봅니다. 구조는 같고 배치만 다릅니다.
 * 다음 세션의 월간 PDF가 같은 필터(parseStudentRecordFilter)와 범위(getStudentScope)를 씁니다.
 */
async function StudentContent({
  params,
  searchParams,
}: {
  params: Promise<{ studentId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { studentId } = await params;
  const session = await requireStaff();
  await connection();
  const scope = await getStudentScope(session, studentId);
  if (!scope) notFound();

  const now = new Date();
  const query = await searchParams;
  const { filter, invalid } = parseStudentRecordFilter(
    query,
    { classes: scope.classes.map((c) => ({ id: c.id, taskIds: c.tasks.map((t) => t.id) })) },
    now,
  );
  // 완성 시간 추이의 기간은 "달"과 따로 고릅니다(최근 3/6/12개월). 반·과제는 같은 필터를 씁니다.
  const trendMonths = parseTrendMonths(query.trend);
  const range = trendRange(trendMonths, now);
  const [submissions, durations, canLink] = await Promise.all([
    listStudentSubmissions(scope, filter),
    listStudentDurations(scope, filter, range),
    canManageGuardianLink(session, scope.student.id),
  ]);
  // 보호자 링크는 관리자와, 담당 반에 지금 등록된 학생의 강사만 다룹니다(권한은 서버 액션이 다시 확인).
  const link = canLink ? await getLinkStatus(scope.student.id) : null;
  const linkStatus = !canLink
    ? null
    : !link
      ? ({ kind: "none" } as const)
      : link.revokedAt
        ? ({ kind: "revoked", revokedAt: formatKstDayTime(link.revokedAt) } as const)
        : ({
            kind: "active",
            createdAt: formatKstDayTime(link.createdAt),
            lastAccessed: link.lastAccessedAt ? formatKstDayTime(link.lastAccessedAt) : null,
          } as const);
  // 반을 고르지 않았고 반이 여럿이면 과제 이름 옆에 반을 붙입니다(반마다 같은 이름의 과제가 있을 수 있음).
  const showClass = shouldShowClass(filter.classId, scope.classes.length);
  const trendHref = (months: TrendMonths) =>
    `/teacher/dashboard/students/${scope.student.id}?${studentRecordQuery(filter)}` +
    (months === DEFAULT_TREND_MONTHS ? "" : `&trend=${months}`);

  const pdfHref = `/api/exports/student-pdf?studentId=${scope.student.id}&${studentRecordQuery(filter)}`;
  const enrolled = scope.classes.filter((c) => c.removedAt === null).map((c) => c.name);
  const description =
    enrolled.length > 0 ? `${enrolled.join(", ")}` : scope.classes.length > 0 ? "지금 등록된 반 없음" : undefined;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={`${scope.student.name} 학생`}
        description={description}
        actions={
          // 월간 PDF(지금 보는 조건 그대로). 권한·필터는 Route Handler가 같은 함수로 다시 확인합니다.
          <>
            <a href={`${pdfHref}`} target="_blank" rel="noopener" className="btn-secondary">
              <FileText aria-hidden className="size-4" />
              PDF 미리 보기
            </a>
            <a href={`${pdfHref}&download=1`} className="btn-secondary">
              <Download aria-hidden className="size-4" />
              PDF 내려받기
            </a>
          </>
        }
      />

      <FilterForm studentId={scope.student.id} scope={scope} filter={filter} trendMonths={trendMonths} now={now} />
      {invalid && (
        <FormNotice>
          고른 조건 중 볼 수 없는 값이 있어 기본값으로 바꿔 보여 줍니다. 과제는 그 과제의 반과 함께 고르세요.
        </FormNotice>
      )}

      {linkStatus && <GuardianCard studentId={scope.student.id} status={linkStatus} />}

      {scope.classes.length > 0 && (
        <DurationTrend
          charts={buildTrendCharts(durations, showClass)}
          months={trendMonths}
          hrefFor={trendHref}
        />
      )}

      {submissions.length === 0 ? (
        <EmptyState
          title="선택한 기간에 연습 기록이 없습니다"
          description={
            scope.classes.length === 0
              ? "이 학생은 등록된 반이 없습니다."
              : "다른 달이나 반을 골라 보세요. 학생이 수업 중에 연습을 제출하면 여기에 모입니다."
          }
        />
      ) : (
        <>
          <TaskSummary submissions={submissions} showClass={showClass} monthLabel={filter.month.label} />
          <RecordList submissions={submissions} showClass={showClass} />
        </>
      )}
    </div>
  );
}

/** 월·반·과제 고르기. 주소(GET)로 보내 공유·뒤로 가기가 됩니다. 폼은 한 벌만 두고 배치만 바꿉니다. */
function FilterForm({
  studentId,
  scope,
  filter,
  trendMonths,
  now,
}: {
  studentId: string;
  scope: StudentScope;
  filter: StudentRecordFilter;
  trendMonths: TrendMonths;
  now: Date;
}) {
  return (
    <form
      action={`/teacher/dashboard/students/${studentId}`}
      // 필터가 바뀌면 고른 값이 남지 않게 새로 그립니다(cacheComponents, ui.md).
      key={`${filter.month.key}-${filter.classId}-${filter.taskId}`}
      className="flex flex-wrap items-end gap-2"
      aria-label="기록 조건"
    >
      <label className="field-label min-w-36 flex-1">
        달
        <select name="month" defaultValue={filter.month.key} className="field-input">
          {recentMonths(now).map((m) => (
            <option key={m.key} value={m.key}>
              {m.label}
            </option>
          ))}
        </select>
      </label>
      <label className="field-label min-w-36 flex-1">
        반
        <select name="classId" defaultValue={filter.classId ?? ""} className="field-input">
          <option value="">전체</option>
          {scope.classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.archivedAt ? " (보관됨)" : ""}
            </option>
          ))}
        </select>
      </label>
      <label className="field-label min-w-36 flex-1">
        과제
        <select name="taskId" defaultValue={filter.taskId ?? ""} className="field-input">
          <option value="">전체</option>
          {scope.classes.map((c) =>
            c.tasks.length === 0 ? null : (
              <optgroup key={c.id} label={c.name}>
                {c.tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                    {t.hidden ? " (숨김)" : ""}
                  </option>
                ))}
              </optgroup>
            ),
          )}
        </select>
      </label>
      {/* 조건을 바꿔도 고른 추이 기간은 그대로 둡니다. */}
      {trendMonths !== DEFAULT_TREND_MONTHS && <input type="hidden" name="trend" value={trendMonths} />}
      <button type="submit" className="btn-primary">
        보기
      </button>
    </form>
  );
}

/** 과제별 요약: 횟수, 최고 기록(가장 짧은 시간), 첫 → 마지막. PC는 표, 모바일은 카드 */
function TaskSummary({
  submissions,
  showClass,
  monthLabel,
}: {
  submissions: StudentSubmission[];
  showClass: boolean;
  monthLabel: string;
}) {
  const stats = taskStats(submissions, showClass);

  return (
    <section aria-labelledby="summary-title" className="flex flex-col gap-3">
      <h2 id="summary-title" className="text-xl font-semibold">
        과제별 요약 <span className="text-base font-normal text-muted tabular-nums">{monthLabel}</span>
      </h2>
      <div className="panel hidden overflow-hidden md:block">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="border-b bg-secondary/60 text-xs font-medium text-muted">
            <tr>
              <th scope="col" className="w-[34%] px-4 py-3 font-medium">과제</th>
              <th scope="col" className="w-[12%] px-4 py-3 font-medium">횟수</th>
              <th scope="col" className="w-[20%] px-4 py-3 font-medium">최고 기록</th>
              <th scope="col" className="px-4 py-3 font-medium">첫 → 마지막</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {stats.map((s) => (
              <tr key={s.taskId}>
                <td className="px-4 py-3 break-words">{s.label}</td>
                <td className="px-4 py-3 tabular-nums text-secondary-foreground">{s.count}회</td>
                <td className="px-4 py-3 tabular-nums text-secondary-foreground">{formatDuration(s.bestSeconds)}</td>
                <td className="px-4 py-3 tabular-nums text-secondary-foreground">
                  {formatDuration(s.firstSeconds)} → {formatDuration(s.lastSeconds)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="panel divide-y md:hidden">
        {stats.map((s) => (
          <li key={s.taskId} className="flex flex-col gap-1 px-4 py-3">
            <p className="text-base font-medium break-words">
              {s.label}
              <span className="ml-2 text-sm font-normal text-muted tabular-nums">{s.count}회</span>
            </p>
            <p className="text-sm text-secondary-foreground tabular-nums">
              최고 {formatDuration(s.bestSeconds)} · {formatDuration(s.firstSeconds)} →{" "}
              {formatDuration(s.lastSeconds)}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 기록 목록(제출 일시 순). 사진은 권한을 확인하는 /api/photos 경로로만 불러옵니다. */
function RecordList({ submissions, showClass }: { submissions: StudentSubmission[]; showClass: boolean }) {
  return (
    <section aria-labelledby="records-title" className="flex flex-col gap-3">
      <h2 id="records-title" className="text-xl font-semibold">
        기록 <span className="text-base font-normal text-muted tabular-nums">{submissions.length}건</span>
      </h2>
      <ol className="panel divide-y">
        {submissions.map((s) => (
          <li key={s.id} className="flex flex-col gap-3 px-4 py-4">
            <div className="flex flex-col gap-0.5">
              <p className="text-base font-medium break-words">
                {taskLabel(s, showClass)}
                <span className="ml-2 text-sm font-normal text-muted tabular-nums">
                  완성 {formatDuration(s.durationSeconds)}
                </span>
              </p>
              <p className="text-sm text-muted tabular-nums">
                {formatKstDayTime(s.submittedAt)} 제출{showClass ? "" : ` · ${s.className}`}
              </p>
            </div>
            {s.memo && <p className="text-sm whitespace-pre-line break-words">{s.memo}</p>}
            {s.photoIds.length > 0 && (
              <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:grid md:grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] md:overflow-visible md:px-0">
                {s.photoIds.map((photoId, i) => (
                  <li key={photoId} className="size-32 shrink-0 md:aspect-square md:size-auto">
                    <a
                      href={`/api/photos/${photoId}`}
                      target="_blank"
                      rel="noopener"
                      aria-label={`${s.taskName} 사진 ${i + 1} 크게 보기`}
                      className="block size-full overflow-hidden rounded-lg border focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {/* 권한 확인 경로의 사진이라 next/image 최적화를 거치지 않습니다. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/api/photos/${photoId}?size=thumb`} alt="" loading="lazy" className="size-full object-cover" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function StudentSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-5 w-24" />
      </div>
      <Skeleton className="h-11" />
      <Skeleton className="h-[280px] rounded-xl" />
      <Skeleton className="h-[140px] rounded-xl" />
      <Skeleton className="h-[240px] rounded-xl" />
    </LoadingRegion>
  );
}
