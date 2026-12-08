/**
 * PDF 기록 목록의 쪽 나눔 계산(순수, plans/export-spec.md 3장 "배치 규칙").
 * - 기록 하나의 첫 부분(머리줄 + 완성 시간 + 메모 + 첫 사진 줄)이 남은 자리에 안 들어가면 통째로 다음 쪽으로 넘깁니다.
 * - 사진 줄 사이에서는 쪽을 넘길 수 있습니다.
 * - 한 쪽보다 큰 덩어리는 넘겨도 안 들어가므로 새 쪽 맨 위에서 시작합니다(넘친 부분은 잘리지 않게 그리는 쪽이 처리).
 * 단위는 PDF 포인트이고 y는 위에서 아래로 커집니다.
 */

export type BlockSize = {
  /** 첫 부분 높이(첫 사진 줄 포함) */
  head: number;
  /** 두 번째 사진 줄부터의 높이 */
  rows: number[];
};

export type Placement = { page: number; y: number };

export type BlockPlacement = { head: Placement; rows: Placement[] };

export type PageFrame = {
  /** 본문 위·아래 끝 */
  top: number;
  bottom: number;
  /** 덩어리 사이 간격 */
  gap: number;
};

export function paginate(
  blocks: readonly BlockSize[],
  frame: PageFrame,
  start: Placement,
): { placements: BlockPlacement[]; pageCount: number } {
  let page = start.page;
  let y = start.y;
  const placements: BlockPlacement[] = [];

  const fit = (height: number) => {
    if (y + height > frame.bottom && y > frame.top) {
      page += 1;
      y = frame.top;
    }
    const at = { page, y };
    y += height;
    return at;
  };

  blocks.forEach((block, index) => {
    if (index > 0) y += frame.gap;
    const head = fit(block.head);
    const rows = block.rows.map((h) => fit(h));
    placements.push({ head, rows });
  });
  return { placements, pageCount: page + 1 };
}
