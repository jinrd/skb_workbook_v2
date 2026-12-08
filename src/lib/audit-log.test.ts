import { describe, expect, it } from "vitest";
import { diffChanges } from "./audit-log";

type Row = { name: string; description: string | null; minutes: number };
const keys = ["name", "description", "minutes"] as const;

describe("diffChanges", () => {
  it("바뀐 칸이 없으면 빈 객체", () => {
    const row: Row = { name: "A반", description: null, minutes: 10 };
    expect(diffChanges<Row>(row, { ...row }, keys)).toEqual({});
  });

  it("바뀐 칸만 전후 값으로 돌려줌", () => {
    const before: Row = { name: "A반", description: "오전", minutes: 10 };
    const after: Row = { name: "B반", description: "오전", minutes: 15 };
    expect(diffChanges<Row>(before, after, keys)).toEqual({
      name: { from: "A반", to: "B반" },
      minutes: { from: 10, to: 15 },
    });
  });

  it("설명을 지우거나(null) 새로 쓰는 것도 변경", () => {
    const withText: Row = { name: "A반", description: "오전", minutes: 10 };
    const empty: Row = { name: "A반", description: null, minutes: 10 };
    expect(diffChanges<Row>(withText, empty, keys)).toEqual({
      description: { from: "오전", to: null },
    });
    expect(diffChanges<Row>(empty, withText, keys)).toEqual({
      description: { from: null, to: "오전" },
    });
  });

  it("null과 undefined는 같은 '값 없음'", () => {
    const before = { name: "A반", description: null, minutes: 10 };
    const after = { name: "A반", description: undefined, minutes: 10 };
    expect(
      diffChanges<Record<string, unknown>>(before, after, [...keys]),
    ).toEqual({});
  });

  it("숫자 0과 빈 값은 다름", () => {
    const before = { name: "A반", description: null, minutes: 0 };
    const after = { name: "A반", description: null, minutes: null };
    expect(
      diffChanges<Record<string, unknown>>(before, after, [...keys]),
    ).toEqual({ minutes: { from: 0, to: null } });
  });

  it("keys에 없는 칸은 비교하지 않음", () => {
    const before: Row = { name: "A반", description: null, minutes: 10 };
    const after: Row = { name: "B반", description: null, minutes: 10 };
    expect(diffChanges<Row>(before, after, ["minutes"])).toEqual({});
  });
});
