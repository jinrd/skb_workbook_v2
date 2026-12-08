import { describe, expect, it } from "vitest";
import { buildClassTrend, buildTrendCharts, durationTicks, MAX_DOTS, parseTrendMonths, trendRange, type TrendInput } from "./duration-trend";

describe("parseTrendMonths", () => {
  it("3·6·12만 받고 나머지는 3개월", () => {
    expect(parseTrendMonths(undefined)).toBe(3);
    expect(parseTrendMonths("6")).toBe(6);
    expect(parseTrendMonths(["12", "3"])).toBe(12);
    expect(parseTrendMonths("5")).toBe(3);
    expect(parseTrendMonths("abc")).toBe(3);
  });
});

describe("trendRange (KST)", () => {
  it("KST 12-01 00:30(UTC로는 11-30)이면 이번 달은 12월, 3개월은 10~12월", () => {
    const range = trendRange(3, new Date("2026-12-01T00:30:00+09:00"));
    expect(range.start.toISOString()).toBe("2026-09-30T15:00:00.000Z");
    expect(range.end.toISOString()).toBe("2026-12-31T15:00:00.000Z");
  });

  it("KST 1월 1일 00:10이면 해를 넘겨 전년 11월부터", () => {
    const range = trendRange(3, new Date("2027-01-01T00:10:00+09:00"));
    expect(range.start.toISOString()).toBe("2026-10-31T15:00:00.000Z");
    expect(range.end.toISOString()).toBe("2027-01-31T15:00:00.000Z");
  });

  it("12개월은 작년 같은 달 다음 달부터", () => {
    const range = trendRange(12, new Date("2026-12-31T23:59:00+09:00"));
    expect(range.start.toISOString()).toBe("2025-12-31T15:00:00.000Z");
  });
});

describe("durationTicks", () => {
  it("0부터 최댓값 이상까지 4칸 이하", () => {
    expect(durationTicks(2950)).toEqual([0, 900, 1800, 2700, 3600]);
    expect(durationTicks(45)).toEqual([0, 15, 30, 45]);
    expect(durationTicks(600)).toEqual([0, 300, 600]);
    expect(durationTicks(0)).toEqual([0, 5]);
  });
});

const row = (id: string, taskId: string, at: string, seconds: number, sortOrder = 0): TrendInput => ({
  id,
  taskId,
  taskName: taskId === "t1" ? "커트 기본" : "펌",
  taskSortOrder: sortOrder,
  className: "A반",
  submittedAt: new Date(at),
  durationSeconds: seconds,
});

describe("buildTrendCharts", () => {
  it("과제마다 차트 하나, 과제 순서대로. 점은 제출 일시 순이고 연습 순서로 고르게 띄움", () => {
    const charts = buildTrendCharts(
      [
        row("b", "t2", "2026-11-02T10:00:00+09:00", 1800, 1),
        row("a3", "t1", "2026-12-01T10:30:00+09:00", 2000, 0),
        row("a2", "t1", "2026-12-01T10:00:00+09:00", 2400, 0),
        row("a1", "t1", "2026-10-01T00:00:00+09:00", 3000, 0),
      ],
      false,
    );
    expect(charts.map((c) => c.label)).toEqual(["커트 기본", "펌"]);
    const [cut, perm] = charts;
    expect(cut!.points.map((p) => p.id)).toEqual(["a1", "a2", "a3"]);
    // 같은 날 두 번 낸 점도 겹치지 않음
    expect(cut!.points.map((p) => p.x)).toEqual([0, 50, 100]);
    expect(cut!.changeSeconds).toBe(-1000);
    expect(cut!.yTicks.at(-1)).toEqual({ seconds: 3600, y: 0 });
    expect(cut!.points[0]!.y).toBeCloseTo(100 - (3000 / 3600) * 100, 1);
    expect(cut!.path).toBe(`M0 ${cut!.points[0]!.y} L50 ${cut!.points[1]!.y} L100 ${cut!.points[2]!.y}`);
    // 한 번뿐이면 가운데
    expect(perm!.points[0]!.x).toBe(50);
  });

  it("첫·마지막 날짜는 KST. 해가 다르면 연도를 붙임", () => {
    // UTC로는 12-31 15:30이지만 KST로는 1월 1일
    const [same] = buildTrendCharts(
      [row("a", "t1", "2026-12-01T00:30:00+09:00", 600), row("b", "t1", "2026-12-07T23:50:00+09:00", 500)],
      false,
    );
    expect([same!.firstDate, same!.lastDate]).toEqual(["12월 1일", "12월 7일"]);
    const [cross] = buildTrendCharts(
      [row("a", "t1", "2026-12-30T10:00:00+09:00", 600), row("b", "t1", "2027-01-01T00:30:00+09:00", 500)],
      false,
    );
    expect([cross!.firstDate, cross!.lastDate]).toEqual(["2026년 12월 30일", "2027년 1월 1일"]);
  });

  it(`점이 ${MAX_DOTS}개를 넘으면 점은 숨기고 선만`, () => {
    const many = (n: number) =>
      Array.from({ length: n }, (_, i) =>
        row(`s${String(i).padStart(3, "0")}`, "t1", new Date(Date.UTC(2026, 10, 1) + i * 3600_000).toISOString(), 600),
      );
    expect(buildTrendCharts(many(MAX_DOTS), false)[0]!.showDots).toBe(true);
    expect(buildTrendCharts(many(MAX_DOTS + 1), false)[0]!.showDots).toBe(false);
  });

  it("기록이 없으면 차트 없음", () => {
    expect(buildTrendCharts([], false)).toEqual([]);
  });
});

describe("buildClassTrend", () => {
  const r = (id: string, studentId: string, name: string, at: string, seconds: number, removed = false) => ({
    id,
    studentId,
    studentName: name,
    removed,
    submittedAt: new Date(at),
    durationSeconds: seconds,
  });

  it("기록이 없으면 빈 결과", () => {
    expect(buildClassTrend([])).toEqual({ yTicks: [], rows: [] });
  });

  it("세로축은 반 전체가 공통이고 학생은 이름순, 점은 제출 순", () => {
    const trend = buildClassTrend([
      r("b2", "s2", "하나", "2026-12-02T10:00:00+09:00", 600),
      r("a2", "s1", "가은", "2026-12-02T10:00:00+09:00", 300),
      r("a1", "s1", "가은", "2026-12-01T10:00:00+09:00", 900),
    ]);
    expect(trend.yTicks).toEqual([0, 300, 600, 900]);
    expect(trend.rows.map((x) => x.studentName)).toEqual(["가은", "하나"]);
    const [a, b] = trend.rows;
    expect(a!.points.map((p) => p.id)).toEqual(["a1", "a2"]);
    // 900초는 꼭대기(0%), 300초는 66.67%
    expect(a!.points.map((p) => p.y)).toEqual([0, 66.67]);
    expect(a!.changeSeconds).toBe(-600);
    expect(a!.bestSeconds).toBe(300);
    // 한 번뿐이면 가운데, 선 없음
    expect(b!.points[0]!.x).toBe(50);
    expect(b!.changeSeconds).toBe(0);
  });

  it("뺀 학생의 기록도 남고 removed가 true", () => {
    const trend = buildClassTrend([r("x", "s1", "가은", "2026-12-01T10:00:00+09:00", 60, true)]);
    expect(trend.rows[0]!.removed).toBe(true);
  });

  it("점이 30개를 넘으면 점을 숨김", () => {
    const many = Array.from({ length: MAX_DOTS + 1 }, (_, i) =>
      r(`id${String(i).padStart(2, "0")}`, "s1", "가은", `2026-12-01T10:${String(i).padStart(2, "0")}:00+09:00`, 100 + i),
    );
    expect(buildClassTrend(many).rows[0]!.showDots).toBe(false);
  });
});
