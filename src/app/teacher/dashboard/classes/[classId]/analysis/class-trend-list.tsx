import type { Route } from "next";
import Link from "next/link";
import type { ClassTrend, ClassTrendRow } from "@/lib/duration-trend";
import { formatDuration } from "@/lib/submission-schemas";
import { formatKstDayTime } from "@/lib/time";

/**
 * 반 분석: 학생마다 한 줄(서버 컴포넌트, 2026-12-08). 이름·횟수·최고·변화와 작은 추이선.
 * 세로 눈금은 반 전체가 같습니다(사용자 결정). 선·눈금선은 SVG, 점은 HTML을 %로 놓습니다(학생 추이와 같은 방식).
 */
export function ClassTrendList({ trend }: { trend: ClassTrend }) {
  const top = trend.yTicks.at(-1)!;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-muted tabular-nums">세로축 0 ~ {formatDuration(top)}</p>
      <ul className="panel divide-y">
        {trend.rows.map((row) => (
          <li key={row.studentId}>
            <StudentRow row={row} yTicks={trend.yTicks} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function changeText(row: ClassTrendRow): string | null {
  if (row.count < 2) return null;
  if (row.changeSeconds < 0) return `${formatDuration(-row.changeSeconds)} 빨라짐`;
  if (row.changeSeconds > 0) return `${formatDuration(row.changeSeconds)} 느려짐`;
  return "변화 없음";
}

function StudentRow({ row, yTicks }: { row: ClassTrendRow; yTicks: number[] }) {
  const top = yTicks.at(-1)!;
  const change = changeText(row);
  return (
    <div className="flex flex-col gap-3 px-4 py-4 md:flex-row md:items-center md:gap-6">
      <div className="flex flex-col gap-0.5 md:w-60 md:shrink-0">
        <p className="text-base font-medium break-words">
          <Link
            href={`/teacher/dashboard/students/${row.studentId}` as Route}
            className="underline-offset-2 hover:underline"
          >
            {row.studentName}
          </Link>
          <span className="ml-2 text-sm font-normal text-muted tabular-nums">{row.count}회</span>
          {row.removed && <span className="ml-2 text-xs font-normal text-muted">(반에서 뺌)</span>}
        </p>
        <p className="text-sm text-secondary-foreground tabular-nums">
          최고 {formatDuration(row.bestSeconds)}
          {change && (
            <>
              {" · "}
              {formatDuration(row.firstSeconds)} → {formatDuration(row.lastSeconds)}{" "}
              <span className="font-medium text-foreground">({change})</span>
            </>
          )}
        </p>
      </div>

      {/* flex-1은 가로 배치(md 이상)에서만: 모바일은 세로 배치라 flex-1이면 높이가 0으로 접힙니다. */}
      <div aria-hidden className="relative h-16 md:h-14 md:flex-1">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          {yTicks.map((seconds) => (
            <line
              key={seconds}
              x1={0}
              x2={100}
              y1={100 - (seconds / top) * 100}
              y2={100 - (seconds / top) * 100}
              vectorEffect="non-scaling-stroke"
              className={seconds === 0 ? "stroke-border-strong" : "stroke-border"}
            />
          ))}
          {row.points.length > 1 && (
            <path
              d={row.path}
              fill="none"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              className="stroke-primary"
            />
          )}
        </svg>
        {row.showDots &&
          row.points.map((p) => (
            <span
              key={p.id}
              title={`${formatKstDayTime(p.submittedAt)} · ${formatDuration(p.durationSeconds)}`}
              className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-primary"
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
            />
          ))}
      </div>

      <ol className="sr-only">
        {row.points.map((p) => (
          <li key={p.id}>
            {formatKstDayTime(p.submittedAt)} 완성 {formatDuration(p.durationSeconds)}
          </li>
        ))}
      </ol>
    </div>
  );
}
