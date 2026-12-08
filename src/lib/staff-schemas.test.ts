import { describe, expect, it } from "vitest";
import { createTeacherSchema, resetPasswordSchema } from "./staff-schemas";

const valid = { name: "김강사", username: "Kim.01", password: "password1" };

describe("createTeacherSchema", () => {
  it("아이디는 소문자로 바꾸고 이름 앞뒤 공백은 지움", () => {
    expect(
      createTeacherSchema.parse({ ...valid, name: "  김강사 ", username: " Kim.01 " }),
    ).toEqual({ name: "김강사", username: "kim.01", password: "password1" });
  });

  it("아이디 형식: 3~30자 영문·숫자·_ . 만", () => {
    for (const username of ["ab", "a".repeat(31), "김강사", "kim-01", "kim 01", ""]) {
      expect(createTeacherSchema.safeParse({ ...valid, username }).success).toBe(false);
    }
    for (const username of ["abc", "a".repeat(30), "kim_01.t"]) {
      expect(createTeacherSchema.safeParse({ ...valid, username }).success).toBe(true);
    }
  });

  it("비밀번호는 8~128자, 공백을 지우지 않음", () => {
    expect(createTeacherSchema.safeParse({ ...valid, password: "1234567" }).success).toBe(false);
    expect(createTeacherSchema.safeParse({ ...valid, password: "x".repeat(129) }).success).toBe(false);
    expect(createTeacherSchema.parse({ ...valid, password: " pass word " }).password).toBe(
      " pass word ",
    );
  });

  it("이름은 비울 수 없고 30자까지", () => {
    expect(createTeacherSchema.safeParse({ ...valid, name: "   " }).success).toBe(false);
    expect(createTeacherSchema.safeParse({ ...valid, name: "가".repeat(31) }).success).toBe(false);
  });
});

describe("resetPasswordSchema", () => {
  it("짧은 비밀번호는 한국어 오류", () => {
    const result = resetPasswordSchema.safeParse({ password: "short" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe("비밀번호는 8자 이상이어야 합니다.");
  });
});
