import { kstMidnight, toKstParts } from "./time";
import { taskStats } from "./student-record-view";

/**
 * 완성 시간 추이 차트(순수, 2026-12-08). 학생이 같은 과제를 반복하며 완성 시간이 줄어드는지 봅니다(CLAUDE.md 분석).
 * 차트는 직접 그린 SVG입니다(사용자 결정). 여기서는 좌표를 0~100(%)으로 계산하고, 화면은 그 값을 그대로 씁니다.
 * - 기간: 최근 3/6/12개월(KST 달 단위, 이번 달 포함). 학생 상세의 "달" 필터와 따로 고릅니다(사용자 결정).
 * - 가로축: 연습 순서(1번째, 2번째 …)로 점을 고르게 띄웁니다(사용자 결정). 날짜 축은 한 수업에 여러 번 낸 점이
 *   같은 자리에 겹쳐 모바일에서 읽을 수 없었습니다. 날짜는 아래에 첫·마지막만 적습니다.
 * - 세로축: 0부터. 아래로 갈수록 빠릅니다(완성 시간은 짧을수록 좋음).
 */

export const TREND_MONTH_OPTIONS = [3, 6, 12] as const;
export type TrendMonths = (typeof TREND_MONTH_OPTIONS)[number];
export const DEFAULT_TREND_MONTHS: TrendMonths = 3;

/** 주소의 trend 값. 없거나 고를 수 없는 값이면 기본(3개월) */
export function parseTrendMonths(raw: string | string[] | undefined): TrendMonths {
  const value = Number(Array.isArray(raw) ? raw[0] : raw);
  return (TREND_MONTH_OPTIONS as readonly number[]).includes(value) ? (value as TrendMonths) : DEFAULT_TREND_MONTHS;
}

export type TrendRange = {
  /** (이번 달 − months + 1)월 1일 00:00 KST */
  start: Date;
  /** 다음 달 1일 00:00 KST(포함하지 않음) */
  end: Date;
};

export function trendRange(months: TrendMonths, now: Date): TrendRange {
  const p = toKstParts(now);
  // kstMidnight는 달이 0 이하로 가도 앞 해로 넘깁니다(Date.UTC).
  return { start: kstMidnight(p.year, p.month - months + 1, 1), end: kstMidnight(p.year, p.month + 1, 1) };
}

/** 점이 이보다 많으면 점은 숨기고 선만 그립니다(모바일 폭 약 260px). */
export const MAX_DOTS = 30;

/** 세로축 눈금 간격 후보(초) */
const TICK_STEPS = [5, 10, 15, 30, 60, 120, 300, 600, 900, 1200, 1800, 3600, 5400, 7200, 10800, 14400, 21600, 43200];

/** 0부터 최댓값 이상까지 눈금 2~5개(간격 4칸 이하). 마지막 눈금이 세로축 꼭대기입니다. */
export function durationTicks(maxSeconds: number): number[] {
  const max = Math.max(1, maxSeconds);
  const step = TICK_STEPS.find((s) => Math.ceil(max / s) <= 4) ?? Math.ceil(max / 4);
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: top / step + 1 }, (_, i) => i * step);
}

export type TrendInput = {
  id: string;
  taskId: string;
  taskName: string;
  taskSortOrder: number;
  className: string;
  submittedAt: Date;
  durationSeconds: number;
};

export type TrendChart = {
  taskId: string;
  label: string;
  count: number;
  bestSeconds: number;
  firstSeconds: number;
  lastSeconds: number;
  /** 마지막 − 첫. 음수면 빨라진 것 */
  changeSeconds: number;
  /** x·y는 0~100(%). x는 연습 순서, y는 위가 0입니다. */
  points: { id: string; submittedAt: Date; durationSeconds: number; x: number; y: number }[];
  /** SVG path(viewBox 0 0 100 100) */
  path: string;
  yTicks: { seconds: number; y: number }[];
  /** 가로축 아래 첫·마지막 연습 날짜(KST). 해가 다르면 연도를 붙입니다. */
  firstDate: string;
  lastDate: string;
  showDots: boolean;
};

function dayLabel(date: Date, withYear: boolean): string {
  const p = toKstParts(date);
  return withYear ? `${p.year}년 ${p.month}월 ${p.day}일` : `${p.month}월 ${p.day}일`;
}

const round = (n: number) => Math.round(n * 100) / 100;

/** 과제별 차트(과제 순서). 과제마다 시간 크기가 달라 세로축을 따로 잡습니다. */
export function buildTrendCharts(rows: readonly TrendInput[], showClass: boolean): TrendChart[] {
  return taskStats(rows, showClass).map((stat) => {
    const items = rows
      .filter((r) => r.taskId === stat.taskId)
      .sort((a, b) => a.submittedAt.getTime() - b.submittedAt.getTime() || a.id.localeCompare(b.id));
    const ticks = durationTicks(Math.max(...items.map((r) => r.durationSeconds)));
    const top = ticks.at(-1)!;
    const yOf = (seconds: number) => round(100 - (seconds / top) * 100);
    // 한 번이면 가운데, 여러 번이면 양 끝까지 고르게
    const xOf = (i: number) => (items.length === 1 ? 50 : round((i / (items.length - 1)) * 100));
    const points = items.map((r, i) => ({
      id: r.id,
      submittedAt: r.submittedAt,
      durationSeconds: r.durationSeconds,
      x: xOf(i),
      y: yOf(r.durationSeconds),
    }));
    const first = items[0]!.submittedAt;
    const last = items.at(-1)!.submittedAt;
    const withYear = toKstParts(first).year !== toKstParts(last).year;
    return {
      taskId: stat.taskId,
      label: stat.label,
      count: stat.count,
      bestSeconds: stat.bestSeconds,
      firstSeconds: stat.firstSeconds,
      lastSeconds: stat.lastSeconds,
      changeSeconds: stat.changeSeconds,
      points,
      path: points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" "),
      yTicks: ticks.map((seconds) => ({ seconds, y: yOf(seconds) })),
      firstDate: dayLabel(first, withYear),
      lastDate: dayLabel(last, withYear),
      showDots: points.length <= MAX_DOTS,
    };
  });
}

/** 반 분석(2026-12-08): 한 과제에 대한 학생별 줄 */
export type ClassTrendInput = {
  id: string;
  studentId: string;
  studentName: string;
  /** 지금 이 반에서 빠진 학생이면 true(기록은 그대로 보여 줌) */
  removed: boolean;
  submittedAt: Date;
  durationSeconds: number;
};

export type ClassTrendRow = {
  studentId: string;
  studentName: string;
  removed: boolean;
  count: number;
  bestSeconds: number;
  firstSeconds: number;
  lastSeconds: number;
  /** 마지막 − 첫. 음수면 빨라진 것 */
  changeSeconds: number;
  points: { id: string; submittedAt: Date; durationSeconds: number; x: number; y: number }[];
  path: string;
  showDots: boolean;
};

export type ClassTrend = {
  /** 반 전체 공통 세로축 눈금(0부터). 마지막 눈금이 꼭대기 */
  yTicks: number[];
  rows: ClassTrendRow[];
};

const nameCollator = new Intl.Collator("ko");

/**
 * 한 과제의 학생별 추이(순수). 세로축은 반 전체가 같아 학생끼리 비교할 수 있습니다(사용자 결정).
 * 가로축은 학생마다 연습 순서입니다(학생 상세와 같음). 학생은 이름순입니다.
 */
export function buildClassTrend(rows: readonly ClassTrendInput[]): ClassTrend {
  if (rows.length === 0) return { yTicks: [], rows: [] };
  const yTicks = durationTicks(Math.max(...rows.map((r) => r.durationSeconds)));
  const top = yTicks.at(-1)!;
  const yOf = (seconds: number) => round(100 - (seconds / top) * 100);

  const byStudent = new Map<string, ClassTrendInput[]>();
  for (const r of rows) {
    const list = byStudent.get(r.studentId);
    if (list) list.push(r);
    else byStudent.set(r.studentId, [r]);
  }

  const result = [...byStudent.values()].map((list): ClassTrendRow => {
    const items = [...list].sort((a, b) => a.submittedAt.getTime() - b.submittedAt.getTime() || a.id.localeCompare(b.id));
    const xOf = (i: number) => (items.length === 1 ? 50 : round((i / (items.length - 1)) * 100));
    const points = items.map((r, i) => ({
      id: r.id,
      submittedAt: r.submittedAt,
      durationSeconds: r.durationSeconds,
      x: xOf(i),
      y: yOf(r.durationSeconds),
    }));
    const seconds = items.map((r) => r.durationSeconds);
    const first = seconds[0]!;
    const last = seconds.at(-1)!;
    return {
      studentId: items[0]!.studentId,
      studentName: items[0]!.studentName,
      removed: items[0]!.removed,
      count: items.length,
      bestSeconds: Math.min(...seconds),
      firstSeconds: first,
      lastSeconds: last,
      changeSeconds: last - first,
      points,
      path: points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" "),
      showDots: points.length <= MAX_DOTS,
    };
  });
  result.sort((a, b) => nameCollator.compare(a.studentName, b.studentName) || a.studentId.localeCompare(b.studentId));
  return { yTicks, rows: result };
}
