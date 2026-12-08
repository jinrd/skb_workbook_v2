import { describe, expect, it } from "vitest";
import { summarizeByStudentTask, type StatInput } from "./submission-stats";

const row = (studentName: string, taskName: string, sortOrder: number, iso: string, seconds: number): StatInput => ({
  studentId: `s-${studentName}`,
  studentName,
  taskId: `t-${taskName}`,
  taskName,
  taskSortOrder: sortOrder,
  submittedAt: new Date(iso),
  durationSeconds: seconds,
});

describe("summarizeByStudentTask", () => {
  it("최고(가장 짧음)·평균·첫·마지막·변화, 입력 순서와 무관하게 제출 일시 기준", () => {
    const [stat] = summarizeByStudentTask([
      row("김민지", "커트", 1, "2026-12-03T01:00:00Z", 1500),
      row("김민지", "커트", 1, "2026-12-01T01:00:00Z", 1900),
      row("김민지", "커트", 1, "2026-12-05T01:00:00Z", 1385),
    ]);
    expect(stat).toMatchObject({
      count: 3,
      bestSeconds: 1385,
      averageSeconds: 1595,
      firstSeconds: 1900,
      lastSeconds: 1385,
      changeSeconds: -515,
    });
  });

  it("학생 이름(가나다)순 → 과제 순서", () => {
    const stats = summarizeByStudentTask([
      row("박서연", "커트", 1, "2026-12-01T01:00:00Z", 100),
      row("김민지", "펌", 2, "2026-12-01T01:00:00Z", 100),
      row("김민지", "커트", 1, "2026-12-01T02:00:00Z", 100),
    ]);
    expect(stats.map((s) => `${s.studentName}/${s.taskName}`)).toEqual(["김민지/커트", "김민지/펌", "박서연/커트"]);
  });

  it("한 번만 냈으면 변화 0", () => {
    expect(summarizeByStudentTask([row("김", "커트", 1, "2026-12-01T01:00:00Z", 700)])[0]!.changeSeconds).toBe(0);
  });
});
