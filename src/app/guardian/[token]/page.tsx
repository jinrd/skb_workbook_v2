import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { getGuardianView, type GuardianRecordRow } from "@/lib/guardian";
import type { TodayStatus } from "@/lib/guardian-rules";
import { formatKstDate, formatKstTime, toKstParts } from "@/lib/time";

export const metadata: Metadata = {
  title: "학생 출결 조회 | SKB 실습 기록",
  // 보호자 링크 주소가 검색에 남거나 다른 사이트로 새지 않게 합니다.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/**
 * 보호자 입퇴실 조회(2026-12-08). 보호자가 카톡으로 받은 링크를 휴대폰으로 엽니다(모바일 우선, PC도 같은 한 열).
 * 로그인 없이 열리는 공개 화면이라 자녀 이름과 입퇴실 시각만 보여 줍니다(제출·사진·과제는 읽지 않음).
 * 링크가 없거나 폐기됐으면 이유를 구분하지 않고 not-found.tsx 안내를 보여 줍니다.
 * Suspense 안에서 notFound()를 부르므로 HTTP 상태는 200입니다(화면 틀이 먼저 나감). /join/[token]도 같습니다.
 */
export default function GuardianPage({ params }: PageProps<"/guardian/[token]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-4 sm:p-6">
      <Suspense fallback={<GuardianSkeleton />}>
        <GuardianContent params={params} />
      </Suspense>
    </main>
  );
}

const STATUS_TEXT: Record<TodayStatus, string> = {
  in_class: "수업 중",
  done: "퇴실 완료",
  none: "오늘 기록 없음",
};

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

function dayLabel(date: Date): string {
  const p = toKstParts(date);
  return `${p.month}월 ${p.day}일 (${WEEKDAYS[p.weekday]})`;
}

function timeText(r: GuardianRecordRow): string {
  const entry = `${formatKstTime(r.entryAt)} 입실`;
  return r.exit.status === "exited" ? `${entry} → ${formatKstTime(r.exit.exitAt)} 퇴실` : `${entry} → 수업 중`;
}

async function GuardianContent({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  await connection();
  const now = new Date();
  const view = await getGuardianView(token, now);
  if (!view) notFound();

  return (
    <>
      <header className="flex flex-col gap-1">
        <p className="text-sm text-muted">SKB 미용학원 출결 조회</p>
        <h1 className="text-2xl font-semibold tracking-tight break-words">{view.studentName} 학생</h1>
      </header>

      <section aria-labelledby="today-title" className="panel flex flex-col gap-2 p-5">
        <h2 id="today-title" className="text-sm text-muted tabular-nums">
          오늘 {dayLabel(now)}
        </h2>
        <p role="status" className="text-2xl font-semibold">
          {STATUS_TEXT[view.status]}
        </p>
        {view.latestToday && (
          <p className="text-sm text-secondary-foreground tabular-nums">
            {view.latestToday.className} · {timeText(view.latestToday)}
          </p>
        )}
      </section>

      <section aria-labelledby="recent-title" className="flex flex-col gap-3">
        <h2 id="recent-title" className="text-lg font-semibold">
          최근 30일 출결
        </h2>
        {view.records.length === 0 ? (
          <EmptyState title="최근 30일 출결 기록이 없습니다" description="수업에 입장하면 입실과 퇴실 시각이 여기에 나옵니다." />
        ) : (
          <ol className="panel divide-y">
            {view.records.map((r) => (
              <li key={r.id} className="flex flex-col gap-0.5 px-4 py-3">
                <p className="text-base font-medium tabular-nums">{dayLabel(r.entryAt)}</p>
                <p className="text-sm break-words">{r.className}</p>
                <p className="text-sm text-secondary-foreground tabular-nums">
                  {timeText(r)}
                  {r.exit.status === "exited" && r.exit.source === "auto" ? " (수업 끝 자동 퇴실)" : ""}
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <p className="border-t pt-4 text-xs text-muted">
        입실은 학생이 수업에 입장한 시각이고 실제 건물 출입 시각과 다를 수 있습니다. 시각은 모두 한국 시간입니다.
        {" "}
        <span className="tabular-nums">({formatKstDate(now)} 기준)</span>
      </p>
    </>
  );
}

function GuardianSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-8 w-40" />
      </div>
      <Skeleton className="h-[110px] rounded-xl" />
      <Skeleton className="h-[240px] rounded-xl" />
    </LoadingRegion>
  );
}
