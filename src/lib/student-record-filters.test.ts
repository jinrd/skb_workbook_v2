import { describe, expect, it } from "vitest";
import { parseStudentRecordFilter, studentRecordQuery } from "./student-record-filters";

const scope = {
  classes: [
    { id: "c1", taskIds: ["t1", "t2"] },
    { id: "c2", taskIds: ["t3"] },
  ],
};
// KST 2026-12-01 00:30 (UTC로는 11-30). UTC로 달을 계산하면 11월이 됩니다.
const now = new Date("2026-12-01T00:30:00+09:00");

describe("parseStudentRecordFilter", () => {
  it("값이 없으면 이번 달(KST)·전체 반·전체 과제", () => {
    const { filter, invalid } = parseStudentRecordFilter({}, scope, now);
    expect(invalid).toBe(false);
    expect(filter.month.key).toBe("2026-12");
    expect(filter.month.start.toISOString()).toBe("2026-11-30T15:00:00.000Z");
    expect(filter.month.end.toISOString()).toBe("2026-12-31T15:00:00.000Z");
    expect(filter.classId).toBeNull();
    expect(filter.taskId).toBeNull();
  });

  it("볼 수 있는 반과 그 반의 과제를 받는다", () => {
    const { filter, invalid } = parseStudentRecordFilter({ month: "2026-11", classId: "c1", taskId: "t2" }, scope, now);
    expect(invalid).toBe(false);
    expect(filter).toMatchObject({ classId: "c1", taskId: "t2" });
    expect(filter.month.key).toBe("2026-11");
  });

  it("볼 수 없는 반은 전체로 돌리고 invalid", () => {
    const { filter, invalid } = parseStudentRecordFilter({ classId: "other" }, scope, now);
    expect(invalid).toBe(true);
    expect(filter.classId).toBeNull();
  });

  it("과제만 오면 반은 그 과제의 반", () => {
    expect(parseStudentRecordFilter({ taskId: "t3" }, scope, now)).toMatchObject({
      filter: { classId: "c2", taskId: "t3" },
      invalid: false,
    });
  });

  it("볼 수 없는 과제, 다른 반의 과제는 버리고 invalid", () => {
    expect(parseStudentRecordFilter({ taskId: "tx" }, scope, now)).toMatchObject({
      filter: { classId: null, taskId: null },
      invalid: true,
    });
    expect(parseStudentRecordFilter({ classId: "c2", taskId: "t1" }, scope, now)).toMatchObject({
      filter: { classId: "c2", taskId: null },
      invalid: true,
    });
  });

  it("잘못된 달은 이번 달로", () => {
    const { filter, invalid } = parseStudentRecordFilter({ month: "2026-13" }, scope, now);
    expect(invalid).toBe(true);
    expect(filter.month.key).toBe("2026-12");
  });

  it("주소 검색어로 되돌리기", () => {
    const { filter } = parseStudentRecordFilter({ month: "2026-11", classId: "c1", taskId: "t1" }, scope, now);
    expect(studentRecordQuery(filter)).toBe("month=2026-11&classId=c1&taskId=t1");
  });
});
