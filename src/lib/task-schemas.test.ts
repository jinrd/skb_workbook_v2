import { describe, expect, it } from "vitest";
import { moveDirectionSchema, taskNameSchema } from "./task-schemas";

describe("taskNameSchema", () => {
  it("공백 정리와 NFC, 1~40자", () => {
    expect(taskNameSchema.parse("  커트   기본 ")).toBe("커트 기본");
    expect(taskNameSchema.parse("업스타일".normalize("NFD"))).toBe("업스타일");
    expect(taskNameSchema.safeParse("  ").success).toBe(false);
    expect(taskNameSchema.safeParse("가".repeat(41)).success).toBe(false);
    expect(taskNameSchema.safeParse("가".repeat(40)).success).toBe(true);
  });
});

describe("moveDirectionSchema", () => {
  it("up/down만", () => {
    expect(moveDirectionSchema.safeParse("up").success).toBe(true);
    expect(moveDirectionSchema.safeParse("left").success).toBe(false);
  });
});
