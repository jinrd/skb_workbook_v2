import type { Metadata } from "next";
import type { Route } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireStaff } from "@/lib/authz";
import { formatMinute, WEEKDAY_LABELS } from "@/lib/schedule";
import { formatKstDayTime, formatKstTime, toKstParts } from "@/lib/time";
import { listTodayClasses, type TodayClassCard } from "@/lib/today-classes";
import { TODAY_STATUS_LABELS } from "@/lib/today-classes-rules";

export const metadata: Metadata = {
  title: "오늘 수업 | SKB 실습 기록",
};

export default function TeacherDashboardPage() {
  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <Suspense fallback={<TodaySkeleton />}>
        <TodayClasses />
      </Suspense>
    </div>
  );
}

/**
 * 오늘(KST) 수업 카드. 강사가 수업 중 휴대폰으로 서서 짧게 열고, 사무실 PC에서도 엽니다(구조는 같고 배치만 다름).
 * 레이아웃은 화면을 옮길 때 다시 그려지지 않으므로 권한 확인은 화면마다 따로 합니다.
 * "오늘"과 상태는 요청 시각으로 정하므로 미리 그려 두지 않습니다.
 */
async function TodayClasses() {
  const session = await requireStaff();
  await connection();
  const now = new Date();
  const { cards, next, classCount } = await listTodayClasses(session, now);
  const today = toKstParts(now);
  const dateText = `${today.month}월 ${today.day}일 (${WEEKDAY_LABELS[today.weekday]})`;

  return (
    <>
      <PageHeader title="오늘 수업" description={dateText} />
      {classCount === 0 ? (
        <EmptyState
          title={session.role === "admin" ? "운영 중인 반이 없습니다" : "담당 반이 없습니다"}
          description={
            session.role === "admin"
              ? "반을 만들면 시간표에 맞춰 오늘 수업이 여기에 나옵니다."
              : "원장에게 담당 반 지정을 요청하세요."
          }
          action={
            session.role === "admin" ? (
              <Link href="/teacher/dashboard/classes/new" className="btn-primary">
                반 만들기
              </Link>
            ) : undefined
          }
        />
      ) : cards.length === 0 ? (
        <EmptyState
          title="오늘은 수업이 없습니다"
          description={
            next
              ? `다음 수업: ${formatKstDayTime(next.window.classStart)} ${next.className}`
              : "시간표가 있는 반이 없습니다. 반 설정에서 시간표를 추가하세요."
          }
        />
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {cards.map((card) => (
              <TodayCard key={`${card.classId}-${card.classStart.getTime()}`} card={card} />
            ))}
          </ul>
          {next && cards.every((c) => c.status === "ended") && (
            <p className="text-sm text-secondary-foreground">
              다음 수업: {formatKstDayTime(next.window.classStart)} {next.className}
            </p>
          )}
        </>
      )}
    </>
  );
}

/**
 * 수업 카드(모바일·태블릿) / 한 줄 행(넓은 PC). 같은 DOM이고 배치만 xl:로 바뀝니다(768~1279px는 본문이 좁아 행이 들어가지 않음)(design-guide.md 목록 형태).
 * PC에서는 열 폭을 고정해 행마다 이름·숫자·버튼의 세로 줄이 맞습니다.
 * 끝난 수업은 숫자를 한 줄 글로 줄여 높이를 낮춥니다. 진행 중 수업의 [출석]만 주색으로 눈에 띄게 합니다.
 */
function TodayCard({ card }: { card: TodayClassCard }) {
  const base = `/teacher/dashboard/classes/${card.classId}`;
  const live = card.status === "open" || card.status === "running" || card.status === "grace";
  const ended = card.status === "ended";
  const timeText = `${formatMinute(card.slot.startMinute)}–${formatMinute(card.slot.endMinute)}`;
  const entered = `${card.enteredCount}/${card.rosterCount}명`;

  return (
    <li className="panel flex flex-col gap-4 p-4 xl:flex-row xl:items-center xl:gap-6">
      <div className="flex items-start justify-between gap-3 xl:w-72 xl:shrink-0 xl:items-center">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2
            className={`text-lg font-semibold break-words ${ended ? "text-secondary-foreground" : ""}`}
          >
            {card.className}
          </h2>
          <p className="text-sm text-secondary-foreground tabular-nums">{timeText}</p>
        </div>
        {/* 색만으로 알리지 않고 글자로 씁니다. */}
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
            live ? "bg-primary-soft text-primary" : "bg-secondary text-secondary-foreground"
          }`}
        >
          {TODAY_STATUS_LABELS[card.status]}
        </span>
      </div>

      <div className="flex flex-col gap-2 xl:min-w-0 xl:flex-1">
        {ended ? (
          <p className="text-sm text-secondary-foreground tabular-nums">
            입실 {entered} · 퇴실 {card.exitedCount}명 · 제출 {card.submissionCount}건
          </p>
        ) : (
          <dl className="grid grid-cols-3 divide-x text-sm">
            <Stat label="입실" value={entered} />
            <Stat label="퇴실" value={`${card.exitedCount}명`} />
            <Stat label="제출" value={`${card.submissionCount}건`} />
          </dl>
        )}
        {card.status === "before" && (
          <p className="text-sm text-muted">{formatKstTime(card.opensAt)}부터 학생이 입장할 수 있습니다.</p>
        )}
        {card.status === "grace" && (
          <p className="text-sm text-muted">{formatKstTime(card.closesAt)}에 제출이 마감됩니다.</p>
        )}
      </div>

      <div className="flex gap-2 xl:shrink-0">
        <Link
          href={`${base}/attendance` as Route}
          aria-label={`${card.className} 출석`}
          className={`btn-secondary flex-1 xl:flex-none xl:px-5 ${live ? "border-primary text-primary" : ""}`}
        >
          출석
        </Link>
        <Link
          href={`${base}/records` as Route}
          aria-label={`${card.className} 기록`}
          className="btn-secondary flex-1 xl:flex-none xl:px-5"
        >
          기록
        </Link>
        <Link
          href={base as Route}
          aria-label={`${card.className} QR와 설정`}
          className="btn-secondary flex-1 xl:flex-none xl:px-5"
        >
          QR·설정
        </Link>
      </div>
    </li>
  );
}

/** 라벨 위, 값 아래. 칸 사이는 세로 구분선만 두어 상자 안에 상자를 만들지 않습니다. */
function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 px-3 first:pl-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

/** 실제 카드·행과 같은 높이(모바일·태블릿 198px, 넓은 PC 84px)라 로딩이 끝나도 화면이 밀리지 않습니다. */
function TodaySkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Skeleton className="h-8 w-28" />
        <Skeleton className="h-5 w-24" />
      </div>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-[198px] rounded-xl xl:h-[84px]" />
        <Skeleton className="h-[198px] rounded-xl xl:h-[84px]" />
      </div>
    </LoadingRegion>
  );
}
