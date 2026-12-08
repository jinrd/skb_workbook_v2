import { describe, expect, it } from "vitest";
import { paginate } from "./paginate";

const frame = { top: 50, bottom: 750, gap: 10 };

describe("paginate", () => {
  it("남은 자리에 첫 부분이 안 들어가면 기록을 통째로 다음 쪽 맨 위로", () => {
    const { placements, pageCount } = paginate(
      [{ head: 300, rows: [] }, { head: 300, rows: [] }, { head: 300, rows: [] }],
      frame,
      { page: 0, y: 100 },
    );
    expect(placements.map((p) => p.head)).toEqual([
      { page: 0, y: 100 },
      { page: 0, y: 410 },
      { page: 1, y: 50 }, // 720 + 300 > 750
    ]);
    expect(pageCount).toBe(2);
  });

  it("사진 줄 사이에서는 쪽을 넘긴다", () => {
    const { placements } = paginate([{ head: 400, rows: [200, 200] }], frame, { page: 0, y: 100 });
    expect(placements[0]).toEqual({
      head: { page: 0, y: 100 },
      rows: [
        { page: 0, y: 500 },
        { page: 1, y: 50 }, // 700 + 200 > 750
      ],
    });
  });

  it("딱 맞으면 넘기지 않는다", () => {
    const { placements } = paginate([{ head: 650, rows: [] }], frame, { page: 0, y: 100 });
    expect(placements[0]!.head).toEqual({ page: 0, y: 100 });
  });

  it("한 쪽보다 큰 덩어리는 새 쪽 맨 위에서 시작하고 그 뒤로 이어진다", () => {
    const { placements, pageCount } = paginate(
      [{ head: 100, rows: [] }, { head: 900, rows: [] }],
      frame,
      { page: 0, y: 50 },
    );
    expect(placements[1]!.head).toEqual({ page: 1, y: 50 });
    expect(pageCount).toBe(2);
  });

  it("기록이 없으면 시작 쪽 하나", () => {
    expect(paginate([], frame, { page: 0, y: 300 }).pageCount).toBe(1);
  });
});
