import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { z } from "zod";
import { requireStaff } from "@/lib/authz";
import {
  countClasses,
  listClasses,
  type ClassListItem,
  type ClassListView,
} from "@/lib/classes";
import { summarizeSchedules } from "@/lib/class-schedules";
import { formatKstDate } from "@/lib/time";
import { AllClassesExport } from "./all-classes-export";
import { photoLimitText, submitWindowText } from "./class-setting-display";

export const metadata: Metadata = {
  title: "반 | SKB 실습 기록",
};

/** 주소 ?view=archived면 보관된 반. 그 밖의 값은 운영 중인 반입니다. */
const viewSchema = z.enum(["active", "archived"]).catch("active");

export default function ClassesPage({
  searchParams,
}: PageProps<"/teacher/dashboard/classes">) {
  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <Suspense fallback={<ClassListSkeleton />}>
        <ClassList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function CreateClassButton() {
  return (
    <Link href="/teacher/dashboard/classes/new" className="btn-primary">
      <Plus aria-hidden className="size-4" />
      반 만들기
    </Link>
  );
}

/**
 * 권한 확인과 조회를 함께 합니다. 강사에게는 담당 반만 조회됩니다.
 * 보관된 반도 강사는 담당 반이면 읽기 전용으로 봅니다(2026-12-05 결정).
 */
async function ClassList({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireStaff();
  const view = viewSchema.parse((await searchParams).view);
  const [classes, counts] = await Promise.all([
    listClasses(session, view),
    countClasses(session),
  ]);
  // 권한으로 걸러진 반의 시간표만 읽습니다.
  const schedules = await summarizeSchedules(classes.map((c) => c.id));
  const isAdmin = session.role === "admin";
  const isEmpty = classes.length === 0;
  const isArchivedView = view === "archived";

  return (
    <>
      <PageHeader
        title="반"
        description={isEmpty ? undefined : `${classes.length}개 반`}
        // 비어 있을 때는 빈 상태 안의 버튼 하나만 둡니다(주요 버튼은 화면에 하나).
        actions={isAdmin && !isArchivedView && !isEmpty && <CreateClassButton />}
      />

      {/* 보관된 반이 하나라도 있을 때만 전환을 보여 줍니다. */}
      {(counts.archived > 0 || isArchivedView) && (
        <ViewSwitch view={view} counts={counts} />
      )}

      {isEmpty && isArchivedView ? (
        <EmptyState
          title="보관된 반이 없습니다"
          description="반을 보관하면 기록은 그대로 두고 여기로 옮겨집니다."
        />
      ) : isEmpty ? (
        isAdmin ? (
          <EmptyState
            title="아직 반이 없습니다"
            description="반을 만들면 시간표, 학생 명단, 실습 기록이 반별로 모입니다."
            action={<CreateClassButton />}
          />
        ) : (
          <EmptyState
            title="담당하는 반이 없습니다"
            description="원장님이 반을 배정하면 여기에 나옵니다."
          />
        )
      ) : (
        <>
          <ClassTable classes={classes} schedules={schedules} />
          <ClassCards classes={classes} schedules={schedules} />
        </>
      )}

      {/* 관리자에게만, 반이 하나라도 있으면(보관된 반 포함) 보입니다. */}
      {isAdmin && counts.active + counts.archived > 0 && <AllClassesExport now={new Date()} />}
    </>
  );
}

/**
 * PC: 열을 맞춘 표. 반을 열지 않고도 설정을 비교할 수 있습니다.
 * 행 어디를 눌러도 이동하도록 반 이름 링크를 행 전체로 늘립니다(after:inset-0).
 */
function ClassTable({
  classes,
  schedules,
}: {
  classes: ClassListItem[];
  schedules: Map<string, string>;
}) {
  return (
    <div className="panel hidden overflow-hidden md:block">
      <table className="w-full table-fixed text-left text-sm">
        <thead className="border-b bg-secondary/60 text-xs font-medium text-muted">
          <tr>
            <th scope="col" className="w-[32%] px-4 py-3 font-medium">반</th>
            <th scope="col" className="w-[26%] px-4 py-3 font-medium">시간표</th>
            <th scope="col" className="w-[22%] px-4 py-3 font-medium">제출 시간</th>
            <th scope="col" className="px-4 py-3 font-medium">사진</th>
            <th scope="col" className="w-12 px-4 py-3">
              <span className="sr-only">이동</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {classes.map((item) => (
            <tr
              key={item.id}
              className="relative transition-colors hover:bg-secondary"
            >
              <td className="px-4 py-3">
                <Link
                  href={`/teacher/dashboard/classes/${item.id}`}
                  className="block truncate text-base font-medium after:absolute after:inset-0"
                >
                  {item.name}
                </Link>
                {item.description && (
                  <p className="truncate text-sm text-muted">{item.description}</p>
                )}
                <ArchivedDate archivedAt={item.archivedAt} />
              </td>
              <td className="px-4 py-3 tabular-nums text-secondary-foreground">
                <ScheduleText summary={schedules.get(item.id)} />
              </td>
              <td className="whitespace-nowrap px-4 py-3 tabular-nums text-secondary-foreground">
                {submitWindowText(item)}
              </td>
              <td className="whitespace-nowrap px-4 py-3 tabular-nums text-secondary-foreground">
                {photoLimitText(item)}
              </td>
              <td className="px-4 py-3 text-muted">
                <ChevronRight aria-hidden className="size-4" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** 모바일: 같은 정보를 카드 세로 목록으로. 카드 전체가 링크입니다. */
function ClassCards({
  classes,
  schedules,
}: {
  classes: ClassListItem[];
  schedules: Map<string, string>;
}) {
  return (
    <ul className="flex flex-col gap-3 md:hidden">
      {classes.map((item) => (
        <li key={item.id}>
          <Link
            href={`/teacher/dashboard/classes/${item.id}`}
            className="panel flex items-center gap-3 p-4 transition-colors active:bg-secondary"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="truncate text-base font-semibold">{item.name}</p>
                {item.description && (
                  <p className="truncate text-sm text-muted">{item.description}</p>
                )}
                <ArchivedDate archivedAt={item.archivedAt} />
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm tabular-nums">
                <dt className="text-muted">수업</dt>
                <dd className="text-secondary-foreground">
                  <ScheduleText summary={schedules.get(item.id)} />
                </dd>
                <dt className="text-muted">제출</dt>
                <dd className="text-secondary-foreground">{submitWindowText(item)}</dd>
                <dt className="text-muted">사진</dt>
                <dd className="text-secondary-foreground">{photoLimitText(item)}</dd>
              </dl>
            </div>
            <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** 시간표 요약. 없으면 학생이 제출할 수 없으므로 흐리게 "시간표 없음"으로 알립니다. */
function ScheduleText({ summary }: { summary: string | undefined }) {
  return summary ? <>{summary}</> : <span className="text-muted">시간표 없음</span>;
}

/** 운영 중 ↔ 보관됨 전환. 링크라서 주소로 공유·뒤로 가기가 됩니다. */
function ViewSwitch({
  view,
  counts,
}: {
  view: ClassListView;
  counts: Record<ClassListView, number>;
}) {
  const tabs = [
    { view: "active", label: "운영 중", href: "/teacher/dashboard/classes" },
    {
      view: "archived",
      label: "보관됨",
      href: "/teacher/dashboard/classes?view=archived",
    },
  ] as const;

  return (
    <nav aria-label="반 보기" className="flex gap-1">
      {tabs.map((tab) => {
        const current = tab.view === view;
        return (
          <Link
            key={tab.view}
            href={tab.href}
            aria-current={current ? "page" : undefined}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors ${
              current
                ? "bg-primary-soft text-primary"
                : "text-secondary-foreground hover:bg-secondary"
            }`}
          >
            {tab.label}
            <span className="tabular-nums text-muted">{counts[tab.view]}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** 보관된 반이면 보관한 날짜(KST)를 한 줄로 보여 줍니다. */
function ArchivedDate({ archivedAt }: { archivedAt: Date | null }) {
  if (!archivedAt) return null;
  return (
    <p className="text-xs text-muted tabular-nums">
      {formatKstDate(archivedAt)} 보관
    </p>
  );
}

function ClassListSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">반</h1>
        <Skeleton className="h-5 w-16" />
      </div>
      <div className="flex flex-col gap-3 md:hidden">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-[140px] rounded-xl" />
        ))}
      </div>
      <div className="panel hidden divide-y md:block">
        <div className="h-10" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex h-[69px] items-center gap-8 px-4">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-4 w-24" />
          </div>
        ))}
      </div>
    </LoadingRegion>
  );
}
