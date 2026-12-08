import { describe, expect, it } from "vitest";
import { isRealDate, updateSchema } from "./update-schemas";

const valid = {
  title: " 제목 ",
  body: "내용",
  changeType: "feature",
  version: "",
  appliedOn: "2026-12-08",
  targetPage: "",
};

describe("isRealDate", () => {
  it("있는 날짜만 통과합니다(윤년·월 경계)", () => {
    expect(isRealDate("2024-02-29")).toBe(true);
    expect(isRealDate("2026-02-29")).toBe(false);
    expect(isRealDate("2026-04-31")).toBe(false);
    expect(isRealDate("2026-12-31")).toBe(true);
    expect(isRealDate("2027-01-01")).toBe(true);
    expect(isRealDate("2026-13-01")).toBe(false);
    expect(isRealDate("2026-1-1")).toBe(false);
  });
});

describe("updateSchema", () => {
  it("빈 버전·대상은 null, 제목은 다듬습니다", () => {
    const r = updateSchema.parse(valid);
    expect(r.title).toBe("제목");
    expect(r.version).toBeNull();
    expect(r.targetPage).toBeNull();
  });
  it("목록 밖 유형·대상은 거부합니다", () => {
    expect(updateSchema.safeParse({ ...valid, changeType: "x" }).success).toBe(false);
    expect(updateSchema.safeParse({ ...valid, targetPage: "nope" }).success).toBe(false);
    expect(updateSchema.parse({ ...valid, targetPage: "classes" }).targetPage).toBe("classes");
  });
  it("빈 제목·내용, 없는 날짜는 거부합니다", () => {
    expect(updateSchema.safeParse({ ...valid, title: "  " }).success).toBe(false);
    expect(updateSchema.safeParse({ ...valid, body: "" }).success).toBe(false);
    expect(updateSchema.safeParse({ ...valid, appliedOn: "2026-02-30" }).success).toBe(false);
  });
});
