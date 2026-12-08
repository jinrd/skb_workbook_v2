import { describe, expect, it } from "vitest";
import { newStudentSchema, normalizeStudentName, pinSchema } from "./student-schemas";

describe("normalizeStudentName", () => {
  it("앞뒤 공백 제거, 가운데 공백은 하나로", () => {
    expect(normalizeStudentName("  김 민지  ")).toBe("김 민지");
    expect(normalizeStudentName("김\t\t민지")).toBe("김 민지");
  });

  it("자모가 나뉜 한글(NFD)도 같은 이름으로", () => {
    const decomposed = "김민지".normalize("NFD");
    expect(decomposed).not.toBe("김민지");
    expect(normalizeStudentName(decomposed)).toBe("김민지");
  });
});

describe("pinSchema", () => {
  it("숫자 4자리만, 앞자리 0 유지", () => {
    expect(pinSchema.parse("0427")).toBe("0427");
    expect(pinSchema.parse(" 1234 ")).toBe("1234");
    for (const pin of ["123", "12345", "12a4", "", "１２３４"]) {
      expect(pinSchema.safeParse(pin).success).toBe(false);
    }
  });
});

describe("newStudentSchema", () => {
  it("이름은 1~30자(정리한 뒤)", () => {
    expect(newStudentSchema.safeParse({ name: "   ", pin: "1234" }).success).toBe(false);
    expect(newStudentSchema.safeParse({ name: "가".repeat(31), pin: "1234" }).success).toBe(false);
    expect(newStudentSchema.parse({ name: " 김민지B ", pin: "1234" })).toEqual({
      name: "김민지B",
      pin: "1234",
    });
  });
});
