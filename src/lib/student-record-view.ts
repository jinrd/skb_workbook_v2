import { summarizeByStudentTask } from "./submission-stats";

/**
 * 학생 상세 화면과 월간 PDF가 같이 쓰는 표시 규칙(순수, 2026-12-08).
 * 반을 고르지 않았고 볼 수 있는 반이 여럿이면 과제 이름 옆에 반을 붙입니다(반마다 같은 이름의 과제가 있을 수 있음).
 */

type SubmissionLike = {
  taskId: string;
  taskName: string;
  taskSortOrder: number;
  className: string;
  submittedAt: Date;
  durationSeconds: number;
};

export function shouldShowClass(filterClassId: string | null, scopeClassCount: number): boolean {
  return filterClassId === null && scopeClassCount > 1;
}

export function taskLabel(s: Pick<SubmissionLike, "taskName" | "className">, showClass: boolean): string {
  return showClass ? `${s.taskName} · ${s.className}` : s.taskName;
}

/** 과제별 요약(횟수, 최고, 첫, 마지막). 과제 순서(sortOrder) 순 */
export function taskStats(submissions: readonly SubmissionLike[], showClass: boolean) {
  const byTask = new Map(submissions.map((s) => [s.taskId, s]));
  return summarizeByStudentTask(submissions.map((s) => ({ ...s, studentId: "", studentName: "" }))).map((stat) => ({
    ...stat,
    label: taskLabel(byTask.get(stat.taskId)!, showClass),
  }));
}
