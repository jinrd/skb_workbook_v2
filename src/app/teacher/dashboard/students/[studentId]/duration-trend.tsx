import type { Route } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { TREND_MONTH_OPTIONS, type TrendChart, type TrendMonths } from "@/lib/duration-trend";
import { formatDuration } from "@/lib/submission-schemas";
import { formatKstDayTime } from "@/lib/time";

/**
 * 완성 시간 추이(서버 컴포넌트, 2026-12-08). 과제마다 작은 꺾은선 하나. 아래로 갈수록 빠릅니다.
 * 가로축은 연습 순서(점을 고르게 띄움), 아래에 첫·마지막 날짜를 적습니다. 점이 많으면 선만 그립니다.
 * 직접 그린 SVG입니다(사용자 결정, 브라우저 JS 없음). 선과 눈금선은 SVG(viewBox 0~100, 비율 무시)로 늘려 그리고,
 * 점과 글자는 HTML을 %로 놓아 화면 폭이 바뀌어도 찌그러지거나 작아지지 않게 합니다.
 * 기간은 학생 상세의 "달"과 따로 고르고, 반·과제는 위 조건을 따릅니다.
 */
export function DurationTrend({
  charts,
  months,
  hrefFor,
}: {
  charts: TrendChart[];
  months: TrendMonths;
  hrefFor: (months: TrendMonths) => string;
}) {
  return (
    <section aria-labelledby="trend-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="flex flex-col gap-1">
          <h2 id="trend-title" className="text-xl font-semibold">
            완성 시간 추이
          </h2>
          <p className="text-sm text-muted">연습한 순서대로, 아래로 갈수록 빠릅니다. 반·과제는 위 조건을 따릅니다.</p>
        </div>
        <nav aria-label="추이 기간" className="flex gap-2">
          {TREND_MONTH_OPTIONS.map((m) => (
            <Link
              key={m}
              href={hrefFor(m) as Route}
              aria-current={m === months ? "true" : undefined}
              className="btn-secondary whitespace-nowrap aria-[current]:border-primary aria-[current]:text-primary"
            >
              최근 {m}개월
            </Link>
          ))}
        </nav>
      </div>

      {charts.length === 0 ? (
        <EmptyState
          title={`최근 ${months}개월에 연습 기록이 없습니다`}
          description="기간을 늘리거나 다른 반·과제를 골라 보세요."
        />
      ) : (
        <ul className="panel divide-y">
          {charts.map((chart) => (
            <li key={chart.taskId}>
              <TrendFigure chart={chart} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function changeText(chart: TrendChart): string | null {
  if (chart.count < 2) return null;
  if (chart.changeSeconds < 0) return `${formatDuration(-chart.changeSeconds)} 빨라짐`;
  if (chart.changeSeconds > 0) return `${formatDuration(chart.changeSeconds)} 느려짐`;
  return "변화 없음";
}

function TrendFigure({ chart }: { chart: TrendChart }) {
  const change = changeText(chart);
  return (
    <figure className="flex flex-col gap-4 px-4 py-4">
      <figcaption className="flex flex-col gap-0.5">
        <p className="text-base font-medium break-words">
          {chart.label}
          <span className="ml-2 text-sm font-normal text-muted tabular-nums">{chart.count}회</span>
        </p>
        <p className="text-sm text-secondary-foreground tabular-nums">
          최고 {formatDuration(chart.bestSeconds)}
          {change && (
            <>
              {" · "}
              {formatDuration(chart.firstSeconds)} → {formatDuration(chart.lastSeconds)}{" "}
              <span className="font-medium text-foreground">({change})</span>
            </>
          )}
        </p>
      </figcaption>

      {/* 왼쪽 64px은 세로축 글자, 아래 24px은 첫·마지막 날짜 자리입니다. */}
      <div aria-hidden className="pb-6 pl-16">
        <div className="relative h-36 md:h-44">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            {chart.yTicks.map((t) => (
              <line
                key={t.seconds}
                x1={0}
                x2={100}
                y1={t.y}
                y2={t.y}
                vectorEffect="non-scaling-stroke"
                className={t.seconds === 0 ? "stroke-border-strong" : "stroke-border"}
              />
            ))}
            {chart.points.length > 1 && (
              <path
                d={chart.path}
                fill="none"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                className="stroke-primary"
              />
            )}
          </svg>

          {chart.yTicks.map((t) => (
            <span
              key={t.seconds}
              className="absolute right-full mr-2 -translate-y-1/2 text-xs whitespace-nowrap text-muted tabular-nums"
              style={{ top: `${t.y}%` }}
            >
              {t.seconds === 0 ? "0" : formatDuration(t.seconds)}
            </span>
          ))}
          {/* 가로축 아래: 첫·마지막 연습 날짜. 한 번뿐이면 가운데 하나 */}
          {chart.count === 1 ? (
            <span className="absolute top-full left-1/2 mt-1 -translate-x-1/2 text-xs whitespace-nowrap text-muted tabular-nums">
              {chart.firstDate}
            </span>
          ) : (
            <>
              <span className="absolute top-full left-0 mt-1 text-xs whitespace-nowrap text-muted tabular-nums">
                {chart.firstDate}
              </span>
              <span className="absolute top-full right-0 mt-1 text-right text-xs whitespace-nowrap text-muted tabular-nums">
                {chart.lastDate}
              </span>
            </>
          )}
          {chart.showDots && chart.points.map((p) => (
            <span
              key={p.id}
              title={`${formatKstDayTime(p.submittedAt)} · ${formatDuration(p.durationSeconds)}`}
              className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-primary"
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
            />
          ))}
        </div>
      </div>

      {/* 화면 읽기 프로그램용: 그림 대신 점 목록 */}
      <ol className="sr-only">
        {chart.points.map((p) => (
          <li key={p.id}>
            {formatKstDayTime(p.submittedAt)} 완성 {formatDuration(p.durationSeconds)}
          </li>
        ))}
      </ol>
    </figure>
  );
}
