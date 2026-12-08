import { exportMonthSchema, monthKey, type ExportMonth } from "./export-filters";
import { toKstParts } from "./time";

/**
 * 학생 상세의 기록 필터(순수, 2026-12-08). 화면과 다음 세션의 월간 PDF가 같은 함수를 씁니다(tech-stack.md).
 * - 월: KST 달 "YYYY-MM". 없거나 잘못되면 이번 달
 * - 반: 볼 수 있는 반 중 하나 또는 전체(null). 볼 수 없는 반이면 전체로 돌림
 * - 과제: 볼 수 있는 반의 과제(숨긴 과제 포함) 또는 전체(null). 과제는 한 반에만 속하므로 과제만 오면 반은 그 과제의 반입니다.
 *   반과 과제가 서로 맞지 않으면 과제를 버립니다.
 * 잘못된 값을 기본값으로 돌렸으면 invalid가 true입니다(화면은 안내, PDF는 400).
 */

export type StudentRecordFilter = {
  month: ExportMonth;
  classId: string | null;
  taskId: string | null;
};

export type FilterScope = {
  /** 이 사용자가 이 학생에 대해 볼 수 있는 반과 각 반의 과제 id */
  classes: { id: string; taskIds: string[] }[];
};

type RawInput = Record<string, string | string[] | undefined>;

const pick = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined;

export function parseStudentRecordFilter(
  input: RawInput,
  scope: FilterScope,
  now: Date,
): { filter: StudentRecordFilter; invalid: boolean } {
  let invalid = false;
  const today = toKstParts(now);
  const thisMonth = exportMonthSchema.parse(monthKey(today.year, today.month));

  const monthRaw = pick(input.month);
  let month = thisMonth;
  if (monthRaw !== undefined) {
    const parsed = exportMonthSchema.safeParse(monthRaw);
    if (parsed.success) month = parsed.data;
    else invalid = true;
  }

  const classRaw = pick(input.classId);
  let cls = classRaw === undefined ? undefined : scope.classes.find((c) => c.id === classRaw);
  if (classRaw !== undefined && !cls) invalid = true;

  const taskRaw = pick(input.taskId);
  let taskId: string | null = null;
  if (taskRaw !== undefined) {
    const owner = scope.classes.find((c) => c.taskIds.includes(taskRaw));
    if (owner && (!cls || cls.id === owner.id)) {
      taskId = taskRaw;
      cls = owner;
    } else {
      invalid = true;
    }
  }

  return { filter: { month, classId: cls?.id ?? null, taskId }, invalid };
}

/** 필터를 주소의 검색어로(기본값은 뺌). 화면 링크와 PDF 주소가 같이 씁니다. */
export function studentRecordQuery(filter: StudentRecordFilter): string {
  const params = new URLSearchParams({ month: filter.month.key });
  if (filter.classId) params.set("classId", filter.classId);
  if (filter.taskId) params.set("taskId", filter.taskId);
  return params.toString();
}
