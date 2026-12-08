import { describe, expect, it } from "vitest";
import { escapeLike, parseStudentSearch, STUDENT_SEARCH_MAX } from "./student-search-filter";

describe("parseStudentSearch", () => {
  it("공백을 떼고, 없거나 배열이면 빈 문자열·첫 값", () => {
    expect(parseStudentSearch({ q: "  김민 " })).toBe("김민");
    expect(parseStudentSearch({})).toBe("");
    expect(parseStudentSearch({ q: ["가", "나"] })).toBe("가");
  });
  it("30자에서 자릅니다", () => {
    expect(parseStudentSearch({ q: "가".repeat(40) })).toHaveLength(STUDENT_SEARCH_MAX);
  });
});

describe("escapeLike", () => {
  it("와일드카드와 역슬래시를 글자 그대로 바꿉니다", () => {
    expect(escapeLike("100%_a\\b")).toBe("100\\%\\_a\\\\b");
    expect(escapeLike("김민")).toBe("김민");
  });
});
