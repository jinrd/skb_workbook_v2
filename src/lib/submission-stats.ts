/**
 * 학생·과제별 완성 시간 통계(순수). Excel "학생·과제별" 시트, 나중의 PDF·분석이 같이 씁니다.
 * 완성 시간은 짧을수록 좋습니다. 첫·마지막은 제출 일시 기준입니다(plans/export-spec.md).
 */

export type StatInput = {
  studentId: string;
  studentName: string;
  taskId: string;
  taskName: string;
  taskSortOrder: number;
  submittedAt: Date;
  durationSeconds: number;
};

export type StudentTaskStat = {
  studentId: string;
  studentName: string;
  taskId: string;
  taskName: string;
  count: number;
  bestSeconds: number;
  averageSeconds: number;
  firstSeconds: number;
  lastSeconds: number;
  /** 마지막 − 첫. 음수면 빨라진 것 */
  changeSeconds: number;
};

const collator = new Intl.Collator("ko");

export function summarizeByStudentTask(rows: StatInput[]): StudentTaskStat[] {
  const groups = new Map<string, StatInput[]>();
  for (const row of rows) {
    const key = `${row.studentId}\u0000${row.taskId}`;
    const list = groups.get(key);
    if (list) list.push(row);
    else groups.set(key, [row]);
  }
  const stats = [...groups.values()].map((items) => {
    const sorted = [...items].sort((a, b) => a.submittedAt.getTime() - b.submittedAt.getTime());
    const seconds = sorted.map((r) => r.durationSeconds);
    const first = seconds[0]!;
    const last = seconds.at(-1)!;
    return {
      sortOrder: sorted[0]!.taskSortOrder,
      stat: {
        studentId: sorted[0]!.studentId,
        studentName: sorted[0]!.studentName,
        taskId: sorted[0]!.taskId,
        taskName: sorted[0]!.taskName,
        count: seconds.length,
        bestSeconds: Math.min(...seconds),
        averageSeconds: Math.round(seconds.reduce((a, b) => a + b, 0) / seconds.length),
        firstSeconds: first,
        lastSeconds: last,
        changeSeconds: last - first,
      },
    };
  });
  stats.sort(
    (a, b) =>
      collator.compare(a.stat.studentName, b.stat.studentName) ||
      a.stat.studentId.localeCompare(b.stat.studentId) ||
      a.sortOrder - b.sortOrder ||
      a.stat.taskId.localeCompare(b.stat.taskId),
  );
  return stats.map((s) => s.stat);
}
