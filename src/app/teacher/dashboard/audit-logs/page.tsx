import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import {
  monthParam,
  parseAuditFilter,
  shiftMonth,
  type AuditFilter,
} from "@/lib/audit-filter";
import {
  AUDIT_LOG_LIMIT,
  listAuditLogs,
  type AuditLogRow,
} from "@/lib/audit-log";
import { requireAdmin } from "@/lib/authz";
import { listClasses, type ClassListItem } from "@/lib/classes";
import { formatKstIso, toKstParts } from "@/lib/time";
import { FormNotice } from "../classes/class-form-fields";
import {
  describeAuditEntry,
  isAllClassesAction,
  isStaffAction,
  isStudentLevelAction,
  isUpdateAction,
  type AuditLine,
} from "./audit-log-text";

export const metadata: Metadata = {
  title: "변경 기록 | SKB 실습 기록",
};

const PATH = "/teacher/dashboard/audit-logs";
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

export default function AuditLogsPage({
  searchParams,
}: PageProps<"/teacher/dashboard/audit-logs">) {
  return (
    <div className="flex max-w-4xl flex-col gap-6">
      {/* 페이지 머리도 권한 확인 뒤에 그립니다. 강사에게는 이 화면이 있다는 것도 보이지 않게 합니다. */}
      <Suspense fallback={<AuditLogsSkeleton />}>
        <AuditLogsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/** 관리자만 봅니다(강사는 404). 필터는 주소에서 읽고 잘못된 값은 이번 달·모든 반으로 되돌립니다. */
async function AuditLogsContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireAdmin();
  const params = await searchParams;
  // "이번 달"은 요청할 때의 시각으로 정합니다(미리 그려 두지 않음).
  await connection();
  const now = new Date();
  const filter = parseAuditFilter(params, now);

  // 보관된 반의 기록도 볼 수 있게 선택지에 함께 넣습니다(운영 중인 반 먼저).
  const [rows, activeClasses, archivedClasses] = await Promise.all([
    listAuditLogs(filter),
    listClasses(session, "active"),
    listClasses(session, "archived"),
  ]);
  const classes = [...activeClasses, ...archivedClasses];
  const truncated = rows.length > AUDIT_LOG_LIMIT;
  const shown = truncated ? rows.slice(0, AUDIT_LOG_LIMIT) : rows;

  const current = toKstParts(now);
  const isCurrentMonth =
    filter.year * 12 + filter.month >= current.year * 12 + current.month;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="변경 기록"
        description="반·시간표·학생 명단·연습 과제·담당 강사·강사 계정을 바꾼 기록입니다. 지우지 않고 남겨 둡니다."
      />
      <FilterBar
        // 필터가 바뀌면 다시 만들어 select가 주소의 값을 따르게 합니다(ui.md: defaultValue와 key).
        key={`${filter.year}-${filter.month}-${filter.classId}`}
        filter={filter}
        classes={classes}
        canGoNext={!isCurrentMonth}
      />

      {truncated && (
        <FormNotice>
          기록이 많아 최근 {AUDIT_LOG_LIMIT}건만 보여 줍니다. 반을 골라 범위를
          좁혀 보세요.
        </FormNotice>
      )}

      {shown.length === 0 ? (
        <EmptyState
          title="이 달에는 변경 기록이 없습니다"
          description="반을 만들거나 고치고, 담당 강사나 강사 계정을 바꾸면 여기에 남습니다."
          action={
            filter.classId && (
              <Link
                href={`${PATH}?month=${monthParam(filter.year, filter.month)}`}
                className="btn-secondary"
              >
                모든 반 보기
              </Link>
            )
          }
        />
      ) : (
        <AuditLogList rows={shown} />
      )}
    </div>
  );
}

function monthHref(year: number, month: number, classId: string | null) {
  const query = new URLSearchParams({ month: monthParam(year, month) });
  if (classId) query.set("classId", classId);
  return `${PATH}?${query.toString()}` as const;
}

/** 달 이동(링크)과 반 고르기(GET 폼). JS가 없어도 동작합니다. */
function FilterBar({
  filter,
  classes,
  canGoNext,
}: {
  filter: AuditFilter;
  classes: ClassListItem[];
  canGoNext: boolean;
}) {
  const prev = shiftMonth(filter.year, filter.month, -1);
  const next = shiftMonth(filter.year, filter.month, 1);
  // 주소의 반이 목록에 없으면(지워진 반) 선택지에 그대로 남겨 지금 무엇을 보는지 알 수 있게 합니다.
  const unknownClass =
    filter.classId !== null && !classes.some((c) => c.id === filter.classId);

  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <nav aria-label="달 이동" className="flex items-center gap-2">
        <Link
          href={monthHref(prev.year, prev.month, filter.classId)}
          aria-label="이전 달"
          className="btn-secondary px-3"
        >
          <ChevronLeft aria-hidden className="size-4" />
        </Link>
        <p
          aria-live="polite"
          className="min-w-28 text-center text-base font-semibold tabular-nums"
        >
          {filter.year}년 {filter.month}월
        </p>
        {canGoNext ? (
          <Link
            href={monthHref(next.year, next.month, filter.classId)}
            aria-label="다음 달"
            className="btn-secondary px-3"
          >
            <ChevronRight aria-hidden className="size-4" />
          </Link>
        ) : (
          // 이번 달보다 뒤에는 기록이 없으므로 누를 수 없게 둡니다.
          <button
            type="button"
            disabled
            aria-label="다음 달"
            className="btn-secondary px-3"
          >
            <ChevronRight aria-hidden className="size-4" />
          </button>
        )}
      </nav>

      <Form action={PATH} className="flex gap-2">
        <input
          type="hidden"
          name="month"
          value={monthParam(filter.year, filter.month)}
        />
        <label htmlFor="audit-class" className="sr-only">
          반
        </label>
        <select
          id="audit-class"
          name="classId"
          defaultValue={filter.classId ?? ""}
          className="field-input min-w-0 flex-1 md:w-56 md:flex-none"
        >
          <option value="">모든 반</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.archivedAt ? `${c.name} (보관됨)` : c.name}
            </option>
          ))}
          {unknownClass && (
            <option value={filter.classId ?? ""}>목록에 없는 반</option>
          )}
        </select>
        <button type="submit" className="btn-secondary">
          보기
        </button>
      </Form>
    </div>
  );
}

type DayGroup = { key: string; label: string; rows: AuditLogRow[] };

/** 최근 순 기록을 KST 날짜별로 묶습니다. 원장은 "언제 무엇이 바뀌었나"를 날짜 순으로 읽습니다. */
function groupByKstDay(rows: AuditLogRow[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const row of rows) {
    const p = toKstParts(row.createdAt);
    const key = `${p.year}-${p.month}-${p.day}`;
    const last = groups.at(-1);
    if (last?.key === key) {
      last.rows.push(row);
    } else {
      groups.push({
        key,
        label: `${p.month}월 ${p.day}일 ${WEEKDAYS[p.weekday]}요일`,
        rows: [row],
      });
    }
  }
  return groups;
}

/**
 * PC와 모바일이 같은 마크업을 씁니다. PC는 [시각][내용][반][바꾼 사람] 4열,
 * 모바일은 [시각][내용] 2열이고 반·바꾼 사람은 내용 아래 작은 줄로 내려갑니다.
 */
const ROW_GRID =
  "grid grid-cols-[3rem_minmax(0,1fr)] gap-x-3 md:grid-cols-[3rem_minmax(0,1fr)_10rem_7rem] md:gap-x-4";

function AuditLogList({ rows }: { rows: AuditLogRow[] }) {
  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted tabular-nums">{rows.length}건</p>
      {/* PC 열 이름. 모바일은 줄마다 모양이 달라 열 이름을 두지 않습니다. */}
      <div
        aria-hidden
        className={`${ROW_GRID} -mb-4 hidden px-6 text-xs font-medium text-muted md:grid`}
      >
        <span>시각</span>
        <span>내용</span>
        <span>반</span>
        <span>바꾼 사람</span>
      </div>

      {groupByKstDay(rows).map((group) => (
        <section
          key={group.key}
          aria-labelledby={`day-${group.key}`}
          className="flex flex-col gap-2"
        >
          <h2
            id={`day-${group.key}`}
            className="text-sm font-semibold text-secondary-foreground tabular-nums"
          >
            {group.label}
          </h2>
          <ol className="panel divide-y">
            {group.rows.map((row) => (
              <AuditLogItem key={row.id} row={row} />
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

function AuditLogItem({ row }: { row: AuditLogRow }) {
  const p = toKstParts(row.createdAt);
  const time = `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
  const { title, lines } = describeAuditEntry(row.action, row.details, {
    studentName: row.studentName,
  });

  return (
    <li className={`${ROW_GRID} gap-y-1 px-4 py-3 md:px-6`}>
      <time
        dateTime={formatKstIso(row.createdAt)}
        className="text-sm text-muted tabular-nums"
      >
        {time}
      </time>

      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-sm font-medium">{title}</p>
        {lines.length > 0 && (
          <ul className="flex flex-col gap-0.5 text-sm">
            {lines.map((line, i) => (
              <AuditLineItem key={i} line={line} />
            ))}
          </ul>
        )}
      </div>

      {/* 모바일: 내용 아래 한 줄. PC: md:contents로 두 칸이 각자 열이 됩니다. */}
      <div className="col-start-2 flex min-w-0 flex-wrap gap-x-3 text-xs text-muted md:contents md:text-sm">
        <p className="min-w-0 truncate md:text-secondary-foreground">
          {row.className !== null && row.classId ? (
            <Link
              href={`/teacher/dashboard/classes/${row.classId}`}
              className="hover:text-foreground hover:underline"
            >
              {row.className}
            </Link>
          ) : row.classId === null && isStaffAction(row.action) ? (
            // 계정 기록은 반과 무관합니다(classId 없음).
            "강사 계정"
          ) : row.classId === null && isStudentLevelAction(row.action) ? (
            "학생 단위"
          ) : row.classId === null && isUpdateAction(row.action) ? (
            "업데이트 게시판"
          ) : row.classId === null && isAllClassesAction(row.action) ? (
            // 연간 정리 배치처럼 모든 반이 대상인 기록
            "전체 반"
          ) : (
            "삭제된 반"
          )}
        </p>
        <p className="min-w-0 truncate md:text-secondary-foreground">
          {row.actorName ?? "자동 작업"}
        </p>
      </div>
    </li>
  );
}

/** "제출 유예 10분 → 30분": 이전 값은 흐리게, 새 값은 굵게. 이 화면에서 눈에 띄는 것은 이 줄 하나입니다. */
function AuditLineItem({ line }: { line: AuditLine }) {
  if (line.kind === "text") {
    return (
      <li className="flex flex-wrap gap-x-2">
        <span className="text-muted">{line.label}</span>
        <span className="font-semibold">{line.text}</span>
      </li>
    );
  }
  return (
    <li className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
      <span className="text-muted">{line.label}</span>
      <span className="text-muted">
        <span className="sr-only">바꾸기 전 </span>
        {line.from}
      </span>
      <ArrowRight aria-hidden className="size-3.5 self-center text-muted" />
      <span className="font-semibold">
        <span className="sr-only">바꾼 뒤 </span>
        {line.to}
      </span>
    </li>
  );
}

function AuditLogsSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-5 w-72 max-w-full" />
      </div>
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <Skeleton className="h-11 w-52" />
        <Skeleton className="h-11 w-full md:w-72" />
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-[200px] rounded-xl" />
      </div>
    </LoadingRegion>
  );
}
