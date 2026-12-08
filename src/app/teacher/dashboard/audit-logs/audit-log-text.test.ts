import { describe, expect, it } from "vitest";
import { describeAuditEntry, isAllClassesAction, isStaffAction, isStudentLevelAction } from "./audit-log-text";

describe("describeAuditEntry", () => {
  it("반 수정: 바뀐 칸마다 라벨과 단위가 붙은 전후 값", () => {
    const result = describeAuditEntry("class.update", {
      changes: {
        gracePeriodMinutes: { from: 10, to: 30 },
        description: { from: null, to: "오전반" },
        maxFileSizeMb: { from: 10, to: 20 },
      },
    });
    expect(result.title).toBe("반 정보를 고쳤습니다");
    expect(result.lines).toEqual([
      { kind: "change", label: "제출 유예", from: "10분", to: "30분" },
      { kind: "change", label: "설명", from: "없음", to: "오전반" },
      { kind: "change", label: "사진 1장 용량", from: "10MB", to: "20MB" },
    ]);
  });

  it("값 0은 '없음'이 아니라 0", () => {
    const result = describeAuditEntry("class.update", {
      changes: { preEntryMinutes: { from: 10, to: 0 } },
    });
    expect(result.lines[0]).toMatchObject({ from: "10분", to: "0분" });
  });

  it("담당 강사 지정·해제: 강사 이름 줄", () => {
    expect(
      describeAuditEntry("class.teacher.assign", {
        teacherId: "u1",
        teacherName: "김강사",
      }),
    ).toEqual({
      title: "담당 강사를 지정했습니다",
      lines: [{ kind: "text", label: "강사", text: "김강사" }],
    });
    expect(
      describeAuditEntry("class.teacher.remove", { teacherName: "" }).lines[0],
    ).toMatchObject({ text: "이름 없음" });
  });

  it("보관과 해제는 문장만", () => {
    expect(describeAuditEntry("class.archive", {})).toEqual({
      title: "반을 보관했습니다",
      lines: [],
    });
    expect(describeAuditEntry("class.unarchive", {}).title).toBe(
      "반 보관을 해제했습니다",
    );
  });

  it("반 만들기는 문장만", () => {
    expect(describeAuditEntry("class.create", { values: {} })).toEqual({
      title: "반을 만들었습니다",
      lines: [],
    });
  });

  it("모르는 종류나 모양이 다른 details는 '알 수 없는 기록'", () => {
    expect(describeAuditEntry("class.delete", {}).title).toBe("알 수 없는 기록");
    expect(describeAuditEntry("class.update", { changes: 3 }).title).toBe(
      "알 수 없는 기록",
    );
    expect(describeAuditEntry("class.teacher.assign", null).title).toBe(
      "알 수 없는 기록",
    );
  });
  it("강사 계정 기록은 강사 이름(만들기는 아이디도)", () => {
    expect(
      describeAuditEntry("staff.create", {
        teacherId: "u1",
        teacherName: "김강사",
        username: "kim01",
      }),
    ).toEqual({
      title: "강사 계정을 만들었습니다",
      lines: [
        { kind: "text", label: "강사", text: "김강사" },
        { kind: "text", label: "아이디", text: "kim01" },
      ],
    });
    expect(
      describeAuditEntry("staff.suspend", { teacherId: "u1", teacherName: "김강사" }),
    ).toEqual({
      title: "강사 계정을 정지했습니다",
      lines: [{ kind: "text", label: "강사", text: "김강사" }],
    });
    expect(describeAuditEntry("staff.unsuspend", { teacherName: "" }).lines[0]).toMatchObject({
      text: "이름 없음",
    });
    expect(describeAuditEntry("staff.password.reset", { teacherName: "김강사" }).title).toBe(
      "강사 비밀번호를 다시 정했습니다",
    );
    expect(describeAuditEntry("staff.suspend", {}).title).toBe("알 수 없는 기록");
  });

  it("계정 기록 구분", () => {
    expect(isStaffAction("staff.create")).toBe(true);
    expect(isStaffAction("class.create")).toBe(false);
  });
  it("시간표 추가·삭제는 요일을 묶은 시간 한 줄", () => {
    expect(
      describeAuditEntry("class.schedule.add", {
        slots: [
          { weekday: 3, startMinute: 1140, endMinute: 1260 },
          { weekday: 1, startMinute: 1140, endMinute: 1260 },
        ],
      }),
    ).toEqual({
      title: "시간표를 추가했습니다",
      lines: [{ kind: "text", label: "시간", text: "월·수 19:00–21:00" }],
    });
    expect(
      describeAuditEntry("class.schedule.remove", {
        slots: [{ weekday: 6, startMinute: 600, endMinute: 720 }],
      }).lines[0],
    ).toMatchObject({ text: "토 10:00–12:00" });
    expect(describeAuditEntry("class.schedule.add", { slots: [] }).title).toBe(
      "알 수 없는 기록",
    );
  });
  it("학생 기록은 화면이 찾은 지금 이름, 없으면 '알 수 없는 학생'", () => {
    expect(
      describeAuditEntry("class.student.add", { studentId: "s1", newStudent: true }, { studentName: "김민지" }),
    ).toEqual({
      title: "새 학생을 등록했습니다",
      lines: [{ kind: "text", label: "학생", text: "김민지" }],
    });
    expect(describeAuditEntry("class.student.add", { studentId: "s1", newStudent: false }).title).toBe(
      "학생을 반에 넣었습니다",
    );
    expect(describeAuditEntry("class.student.remove", { studentId: "s1" }).lines[0]).toMatchObject({
      text: "알 수 없는 학생",
    });
    expect(describeAuditEntry("class.student.pin.reset", { studentId: "s1" }).title).toBe(
      "학생 PIN을 다시 정했습니다",
    );
    expect(describeAuditEntry("class.student.remove", {}).title).toBe("알 수 없는 기록");
  });
  it("연습 과제 기록", () => {
    expect(describeAuditEntry("class.task.add", { taskId: "t1", name: "커트 기본" })).toEqual({
      title: "연습 과제를 추가했습니다",
      lines: [{ kind: "text", label: "과제", text: "커트 기본" }],
    });
    expect(describeAuditEntry("class.task.hide", { taskId: "t1", name: "커트" }).title).toBe(
      "연습 과제를 숨겼습니다",
    );
    expect(describeAuditEntry("class.task.unhide", { taskId: "t1", name: "커트" }).title).toBe(
      "숨긴 연습 과제를 다시 썼습니다",
    );
    expect(
      describeAuditEntry("class.task.rename", { taskId: "t1", from: "커트", to: "커트 기본" }),
    ).toEqual({
      title: "연습 과제 이름을 바꿨습니다",
      lines: [{ kind: "change", label: "과제 이름", from: "커트", to: "커트 기본" }],
    });
    expect(describeAuditEntry("class.task.add", {}).title).toBe("알 수 없는 기록");
  });
  it("반 QR 새로 만들기", () => {
    expect(describeAuditEntry("class.join.regenerate", {})).toEqual({
      title: "반 QR을 새로 만들었습니다",
      lines: [],
    });
  });
});

describe("연간 정리 기록", () => {
  it("연도·건수·백업 파일을 보여 준다", () => {
    const result = describeAuditEntry("submission.cleanup", {
      year: 2024,
      submissions: 120,
      memos: 80,
      photos: 300,
      backupFile: "제출기록_백업_2024.xlsx",
    });
    expect(result.title).toBe("2024년 제출 기록의 메모·사진을 정리했습니다");
    expect(result.lines).toContainEqual({ kind: "text", label: "지운 것", text: "메모 80건, 사진 300장" });
  });

  it("모양이 다르면 알 수 없는 기록", () => {
    expect(describeAuditEntry("submission.cleanup", { year: "2024" }).title).toBe("알 수 없는 기록");
  });
});

describe("업데이트 게시판 기록", () => {
  it("글 쓰기·고치기는 제목을 보여 줍니다", () => {
    const made = describeAuditEntry("update.create", { updateId: "u1", title: "새 기능" });
    expect(made.title).toBe("업데이트 글을 썼습니다");
    expect(made.lines).toEqual([{ kind: "text", label: "제목", text: "새 기능" }]);
    expect(describeAuditEntry("update.edit", { updateId: "u1", title: "새 기능" }).title).toBe("업데이트 글을 고쳤습니다");
    expect(describeAuditEntry("update.edit", {}).title).toBe("알 수 없는 기록");
  });
});

describe("출석 정리 기록", () => {
  it("달과 건수, 백업 파일을 보여 주고 전체 반 기록으로 분류합니다", () => {
    const d = describeAuditEntry("attendance.cleanup", { year: 2026, month: 1, attendances: 42, backupFile: "출석기록_백업_2026-01.xlsx" });
    expect(d.title).toBe("2026년 1월 출석 기록을 정리했습니다");
    expect(d.lines).toHaveLength(2);
    expect(isAllClassesAction("attendance.cleanup")).toBe(true);
    expect(describeAuditEntry("attendance.cleanup", { year: "x" }).title).toBe("알 수 없는 기록");
  });
});

describe("학생 단위 기록", () => {
  it("보호자 링크 기록은 반과 무관한 학생 단위로 분류합니다", () => {
    expect(isStudentLevelAction("guardian.link.issue")).toBe(true);
    expect(isStudentLevelAction("guardian.link.revoke")).toBe(true);
    expect(isStudentLevelAction("class.student.add")).toBe(false);
  });
});
