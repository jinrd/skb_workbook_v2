import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { BackLink, PageHeader } from "@/components/ui/page-header";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { listClassAttendance, type AttendanceRow } from "@/lib/attendance";
import {
  effectiveExit,
  EXIT_SOURCE_LABELS,
  formatStay,
  staySeconds,
  type EffectiveExit,
} from "@/lib/attendance-rules";
import { requireClassAccess } from "@/lib/authz";
import { getClassDetail } from "@/lib/classes";
import { parseRecordRange } from "@/lib/record-filters";
import { formatKstDate, formatKstDayTime, formatKstTime } from "@/lib/time";
import { FormNotice } from "../../class-form-fields";
import { ClassTabs } from "../class-tabs";
import { MonthExport } from "../month-export";
import { RangePicker } from "../range-picker";

export const metadata: Metadata = {
  title: "반 출석 | SKB 실습 기록",
};

export default function ClassAttendancePage({
  params,
  searchParams,
}: PageProps<"/teacher/dashboard/classes/[classId]/attendance">) {
  return (
    <div className="flex max-w-4xl flex-col gap-2">
      <BackLink href="/teacher/dashboard/classes">반 목록</BackLink>
      <Suspense fallback={<AttendanceSkeleton />}>
        <AttendanceContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type Session = {
  classStart: Date;
  classEnd: Date;
  rows: (AttendanceRow & { exit: EffectiveExit })[];
};

/**
 * 반의 출석(2026-12-08). 관리자와 그 반 담당 강사가 봅니다(다른 강사는 404). 보관된 반도 봅니다.
 * 기간(KST 날짜, 기록 탭과 같은 규칙)을 골라 수업별로 학생의 입실·퇴실·퇴실 방식·머문 시간을 보여 줍니다.
 * 강사는 수업 중 휴대폰으로 누가 들어왔는지, 사무실 PC에서 지난 출석을 봅니다. 구조는 같고 배치만 다릅니다
 * (PC 표, 모바일 카드 목록).
 */
async function AttendanceContent({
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
  const [detail, rows] = await Promise.all([getClassDetail(classId), listClassAttendance(classId, range)]);
  if (!detail) notFound();

  // 같은 수업(시작 시각)끼리 묶습니다. 목록은 이미 수업 시작 늦은 순입니다.
  const sessions: Session[] = [];
  for (const row of rows) {
    const last = sessions.at(-1);
    const item = { ...row, exit: effectiveExit(row, now) };
    if (last && last.classStart.getTime() === row.classStart.getTime()) last.rows.push(item);
    else sessions.push({ classStart: row.classStart, classEnd: row.classEnd, rows: [item] });
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={detail.name} description={detail.description} />
      <ClassTabs classId={classId} />

      {detail.archivedAt && (
        <FormNotice>{formatKstDate(detail.archivedAt)}에 보관된 반입니다. 출석은 그대로 볼 수 있습니다.</FormNotice>
      )}

      <RangePicker
        base={`/teacher/dashboard/classes/${classId}/attendance`}
        range={range}
        invalid={invalid}
        now={now}
        noun="출석"
      />

      <MonthExport
        action="/api/exports/attendance"
        classId={classId}
        defaultMonth={range.from.slice(0, 7)}
        now={now}
        className="order-last md:order-none"
        help="그 달의 학생별 요약(출석 횟수, 직접·자동 퇴실, 평균 머문 시간)과 출석 기록이 시트로 나뉘어 들어갑니다."
      />

      {sessions.length === 0 ? (
        <EmptyState
          title="이 기간에 입실한 학생이 없습니다"
          description="학생이 수업 시간에 반 QR로 입장하면 입실이 기록됩니다. 퇴실하지 않은 학생은 제출 마감에 자동으로 퇴실합니다."
        />
      ) : (
        <div className="flex flex-col gap-6">
          {sessions.map((session) => (
            <SessionAttendance key={session.classStart.toISOString()} session={session} />
          ))}
        </div>
      )}
    </div>
  );
}

function SessionAttendance({ session }: { session: Session }) {
  const id = `session-${session.classStart.getTime()}`;
  const inClass = session.rows.filter((r) => r.exit.status === "in_class").length;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id={id} className="text-base font-semibold tabular-nums">
          {formatKstDayTime(session.classStart)}–{formatKstTime(session.classEnd)} 수업
        </h2>
        <p className="text-sm text-muted tabular-nums">
          입실 {session.rows.length}명{inClass > 0 && `, 수업 중 ${inClass}명`}
        </p>
      </header>

      {/* PC: 표 */}
      <div className="panel hidden overflow-hidden md:block">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="border-b bg-secondary/60 text-xs font-medium text-muted">
            <tr>
              <th scope="col" className="w-[30%] px-4 py-3 font-medium">학생</th>
              <th scope="col" className="w-[14%] px-4 py-3 font-medium">입실</th>
              <th scope="col" className="w-[14%] px-4 py-3 font-medium">퇴실</th>
              <th scope="col" className="w-[20%] px-4 py-3 font-medium">퇴실 방식</th>
              <th scope="col" className="px-4 py-3 font-medium">머문 시간</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {session.rows.map((row) => (
              <tr key={row.id}>
                <td className="px-4 py-3 break-words">
                  <StudentName row={row} />
                </td>
                <td className="px-4 py-3 tabular-nums text-secondary-foreground">{formatKstTime(row.entryAt)}</td>
                <td className="px-4 py-3 tabular-nums text-secondary-foreground">
                  {row.exit.status === "exited" ? formatKstTime(row.exit.exitAt) : "—"}
                </td>
                <td className="px-4 py-3 text-secondary-foreground">
                  {row.exit.status === "exited" ? EXIT_SOURCE_LABELS[row.exit.source] : "수업 중"}
                </td>
                <td className="px-4 py-3 tabular-nums text-secondary-foreground">
                  {row.exit.status === "exited" ? formatStay(staySeconds(row.entryAt, row.exit.exitAt)) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 모바일: 카드 목록(같은 정보, 다른 배치) */}
      <ul className="panel divide-y md:hidden">
        {session.rows.map((row) => (
          <li key={row.id} className="flex flex-col gap-1 px-4 py-3">
            <p className="text-base font-medium break-words">
              <StudentName row={row} />
            </p>
            <p className="text-sm text-secondary-foreground tabular-nums">
              {formatKstTime(row.entryAt)} 입실
              {row.exit.status === "exited"
                ? ` → ${formatKstTime(row.exit.exitAt)} 퇴실 (${EXIT_SOURCE_LABELS[row.exit.source]})`
                : " · 수업 중"}
            </p>
            {row.exit.status === "exited" && (
              <p className="text-sm text-muted tabular-nums">
                머문 시간 {formatStay(staySeconds(row.entryAt, row.exit.exitAt))}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function StudentName({ row }: { row: AttendanceRow }) {
  return (
    <>
      {row.studentName}
      {row.removedAt && <span className="ml-2 text-sm font-normal text-muted">(반에서 뺌)</span>}
    </>
  );
}

function AttendanceSkeleton() {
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
