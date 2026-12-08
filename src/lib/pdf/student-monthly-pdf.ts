import PDFDocument from "pdfkit";
import type { TrendChart } from "../duration-trend";
import { formatDuration } from "../submission-schemas";
import { formatKstDayTime } from "../time";
import { paginate, type BlockSize } from "./paginate";

/**
 * 월간 실기 기록 PDF(plans/export-spec.md 3장, 2026-12-08). 학생 1명, A4 세로. pdfkit으로 좌표를 정해 그립니다.
 * - 모든 쪽: 머리(왼쪽 학원 이름, 오른쪽 "학생 · YYYY년 M월"), 꼬리(가운데 "쪽 / 전체 쪽"). 다 그린 뒤 bufferPages로 넣음
 * - 1쪽 위: 제목, 기간, 반·과제, 과제별 표, 과제별 완성 시간 추이(2026-12-08 추가, 한 줄 2개, PDF와 같은 달·필터)
 * - 기록 목록: 제출 일시 순, 기록 하나 = 한 덩어리. 쪽 나눔은 paginate.ts
 * - 사진: 썸네일(긴 변 400px, 2026-12-08 사용자 결정), 2장씩 한 줄, 원본 비율, 폭은 본문 절반, 높이 상한
 * 시각은 모두 KST로 씁니다(formatKstDayTime).
 */

export type PdfPhoto = { bytes: Uint8Array; width: number; height: number };

export type PdfRecord = {
  submittedAt: Date;
  className: string;
  taskName: string;
  durationSeconds: number;
  memo: string | null;
  photos: PdfPhoto[];
};

export type PdfTaskStat = {
  label: string;
  count: number;
  bestSeconds: number;
  firstSeconds: number;
  lastSeconds: number;
};

export type StudentMonthlyPdfInput = {
  academyName: string;
  studentName: string;
  /** "2026년 12월" */
  monthLabel: string;
  /** "2026.12.01 ~ 2026.12.31" */
  rangeText: string;
  /** "오전반" 또는 "전체" */
  classLabel: string;
  /** "커트 기본" 또는 "전체" */
  taskLabel: string;
  stats: PdfTaskStat[];
  /** 과제별 추이(화면 차트와 같은 buildTrendCharts 결과). 비어 있으면 그리지 않습니다. */
  trends: PdfTrend[];
  records: PdfRecord[];
  fonts: { regular: Uint8Array; bold: Uint8Array };
};

export type PdfTrend = Pick<TrendChart, "label" | "points" | "yTicks" | "firstDate" | "lastDate" | "showDots">;

// A4(포인트)와 여백
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN_X = 48;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const FRAME = { top: 64, bottom: PAGE_H - 60, gap: 14 };
const HEADER_Y = 28;
const FOOTER_Y = PAGE_H - 36;
// 사진: 폭은 본문 절반(사이 간격 제외), 세로 사진이 한 쪽을 차지하지 않게 높이 상한
const PHOTO_GAP = 10;
const PHOTO_W = (CONTENT_W - PHOTO_GAP) / 2;
const PHOTO_MAX_H = 230;
const ROW_GAP = 8;

// 추이 차트: 한 줄 2칸. 칸 = 과제 이름 + 그림(왼쪽 눈금 글자 자리) + 첫·마지막 날짜
const TREND_GAP = 16;
const TREND_W = (CONTENT_W - TREND_GAP) / 2;
const TREND_AXIS_W = 46;
const TREND_PLOT_H = 96;
const TREND_DATE_H = 14;
const TREND_ROW_GAP = 18;

const INK = "#1f2328";
const ACCENT = "#0f766e";
const MUTED = "#5b6670";
const LINE = "#d8dcdf";
const HEAD_FILL = "#eef1f0";

/** 사진 한 장의 그릴 크기(비율 유지, 폭 PHOTO_W·높이 PHOTO_MAX_H 안) */
export function photoBox(photo: Pick<PdfPhoto, "width" | "height">): { w: number; h: number } {
  const ratio = photo.height / Math.max(photo.width, 1);
  let w = PHOTO_W;
  let h = w * ratio;
  if (h > PHOTO_MAX_H) {
    h = PHOTO_MAX_H;
    w = h / ratio;
  }
  return { w, h };
}

/** 사진을 2장씩 묶은 줄 */
function photoRows(photos: PdfPhoto[]): PdfPhoto[][] {
  const rows: PdfPhoto[][] = [];
  for (let i = 0; i < photos.length; i += 2) rows.push(photos.slice(i, i + 2));
  return rows;
}

const rowHeight = (row: PdfPhoto[]) => Math.max(...row.map((p) => photoBox(p).h));

export async function buildStudentMonthlyPdf(input: StudentMonthlyPdfInput): Promise<Buffer> {
  const doc = new PDFDocument({
    size: "A4",
    bufferPages: true,
    // 본문 위치는 직접 정합니다. 여백을 작게 두어 머리·꼬리를 쓸 때 pdfkit이 쪽을 더하지 않게 합니다.
    margins: { top: 10, bottom: 10, left: MARGIN_X, right: MARGIN_X },
    info: { Title: `${input.studentName} ${input.monthLabel} 실기 연습 기록`, Creator: "SKB 실습 기록" },
  });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  doc.registerFont("regular", Buffer.from(input.fonts.regular));
  doc.registerFont("bold", Buffer.from(input.fonts.bold));
  const text = (
    value: string,
    x: number,
    y: number,
    opts: { font?: "regular" | "bold"; size?: number; color?: string; width?: number; align?: "left" | "center" | "right" } = {},
  ) => {
    doc
      .font(opts.font ?? "regular")
      .fontSize(opts.size ?? 10)
      .fillColor(opts.color ?? INK)
      .text(value, x, y, { width: opts.width ?? CONTENT_W, align: opts.align ?? "left", lineGap: 2 });
  };
  const measure = (value: string, font: "regular" | "bold", size: number, width = CONTENT_W) =>
    doc.font(font).fontSize(size).heightOfString(value, { width, lineGap: 2 });

  // 1쪽 위: 제목과 조건
  let y = FRAME.top;
  text(`${input.studentName} 학생`, MARGIN_X, y, { font: "bold", size: 20 });
  y += 30;
  text("월간 실기 연습 기록", MARGIN_X, y, { size: 13, color: MUTED });
  y += 24;
  text(`기간 ${input.rangeText}`, MARGIN_X, y, { size: 10 });
  y += 16;
  text(`반: ${input.classLabel} · 과제: ${input.taskLabel}`, MARGIN_X, y, { size: 10 });
  y += 26;

  // 과제별 표
  const cols = [
    { label: "과제", w: CONTENT_W * 0.4 },
    { label: "횟수", w: CONTENT_W * 0.12 },
    { label: "최고 기록", w: CONTENT_W * 0.2 },
    { label: "첫 → 마지막", w: CONTENT_W * 0.28 },
  ];
  const drawRow = (values: string[], rowY: number, head: boolean) => {
    const h = Math.max(...values.map((v, i) => measure(v, head ? "bold" : "regular", 9.5, cols[i]!.w - 12))) + 10;
    if (head) doc.rect(MARGIN_X, rowY, CONTENT_W, h).fill(HEAD_FILL);
    let x = MARGIN_X;
    values.forEach((v, i) => {
      text(v, x + 6, rowY + 5, { font: head ? "bold" : "regular", size: 9.5, width: cols[i]!.w - 12 });
      x += cols[i]!.w;
    });
    doc.moveTo(MARGIN_X, rowY + h).lineTo(MARGIN_X + CONTENT_W, rowY + h).lineWidth(0.5).strokeColor(LINE).stroke();
    return h;
  };
  if (input.stats.length > 0) {
    y += drawRow(cols.map((c) => c.label), y, true);
    for (const s of input.stats) {
      const values = [
        s.label,
        `${s.count}회`,
        formatDuration(s.bestSeconds),
        `${formatDuration(s.firstSeconds)} → ${formatDuration(s.lastSeconds)}`,
      ];
      const h = measure(values[0]!, "regular", 9.5, cols[0]!.w - 12) + 10;
      if (y + h > FRAME.bottom) {
        doc.addPage();
        y = FRAME.top;
      }
      y += drawRow(values, y, false);
    }
    y += 24;
  }

  // 과제별 완성 시간 추이(한 줄 2칸). 줄이 남은 자리에 안 들어가면 다음 쪽으로, 제목은 첫 줄과 함께 넘깁니다.
  if (input.trends.length > 0) {
    const labelH = (t: PdfTrend) => measure(t.label, "bold", 9.5, TREND_W);
    const rows: PdfTrend[][] = [];
    for (let i = 0; i < input.trends.length; i += 2) rows.push(input.trends.slice(i, i + 2));
    const rowH = (row: PdfTrend[]) => Math.max(...row.map(labelH)) + 6 + TREND_PLOT_H + 4 + TREND_DATE_H;
    const headingH = 26;
    if (y + headingH + rowH(rows[0]!) > FRAME.bottom) {
      doc.addPage();
      y = FRAME.top;
    }
    text("과제별 완성 시간 추이", MARGIN_X, y, { font: "bold", size: 12 });
    text("아래로 갈수록 빠릅니다", MARGIN_X, y + 2, { size: 8.5, color: MUTED, align: "right" });
    y += headingH;
    rows.forEach((row, ri) => {
      const h = rowH(row);
      if (ri > 0 && y + h > FRAME.bottom) {
        doc.addPage();
        y = FRAME.top;
      }
      const labelRowH = Math.max(...row.map(labelH));
      row.forEach((t, ci) => drawTrend(t, MARGIN_X + ci * (TREND_W + TREND_GAP), y, labelRowH));
      y += h + TREND_ROW_GAP;
    });
    y += 6;
  }

  function drawTrend(t: PdfTrend, x: number, top: number, labelRowH: number) {
    text(t.label, x, top, { font: "bold", size: 9.5, width: TREND_W });
    const px = x + TREND_AXIS_W;
    const pw = TREND_W - TREND_AXIS_W - 6;
    const py = top + labelRowH + 6;
    const at = (p: { x: number; y: number }) => ({ x: px + (pw * p.x) / 100, y: py + (TREND_PLOT_H * p.y) / 100 });
    for (const tick of t.yTicks) {
      const ty = py + (TREND_PLOT_H * tick.y) / 100;
      doc.moveTo(px, ty).lineTo(px + pw, ty).lineWidth(0.5).strokeColor(LINE).stroke();
      text(formatDuration(tick.seconds), x, ty - 4.5, { size: 7, color: MUTED, width: TREND_AXIS_W - 6, align: "right" });
    }
    const pts = t.points.map(at);
    if (pts.length > 1) {
      doc.moveTo(pts[0]!.x, pts[0]!.y);
      for (const p of pts.slice(1)) doc.lineTo(p.x, p.y);
      doc.lineWidth(1.2).lineJoin("round").strokeColor(ACCENT).stroke();
    }
    // 점이 많으면 선만(화면과 같은 MAX_DOTS 규칙). 한 번뿐이면 점 하나는 꼭 그립니다.
    if (t.showDots || pts.length === 1) for (const p of pts) doc.circle(p.x, p.y, 2).fill(ACCENT);
    const dateY = py + TREND_PLOT_H + 4;
    if (pts.length === 1) {
      text(t.firstDate, px, dateY, { size: 7.5, color: MUTED, width: pw, align: "center" });
    } else {
      text(t.firstDate, px, dateY, { size: 7.5, color: MUTED, width: pw / 2 });
      text(t.lastDate, px + pw / 2, dateY, { size: 7.5, color: MUTED, width: pw / 2, align: "right" });
    }
  }

  if (input.records.length === 0) {
    text("선택한 기간에 연습 기록이 없습니다", MARGIN_X, y, { size: 11, color: MUTED });
  } else {
    // 덩어리 크기 재기 → 쪽 나눔 계산 → 그리기
    const startPage = doc.bufferedPageRange().count - 1;
    const prepared = input.records.map((r, i) => {
      const title = `${i + 1}  ${formatKstDayTime(r.submittedAt)} · ${r.className} · ${r.taskName}`;
      const memo = r.memo ? `메모: ${r.memo}` : null;
      const rows = photoRows(r.photos);
      const titleH = measure(title, "bold", 11);
      const memoH = memo ? measure(memo, "regular", 10) + 4 : 0;
      const textH = 8 + titleH + 4 + 14 + memoH;
      const firstRow = rows[0] ? ROW_GAP + rowHeight(rows[0]) : 0;
      const size: BlockSize = {
        head: textH + firstRow,
        rows: rows.slice(1).map((row) => ROW_GAP + rowHeight(row)),
      };
      return { r, title, memo, rows, titleH, memoH, textH, size };
    });
    const { placements } = paginate(
      prepared.map((p) => p.size),
      FRAME,
      { page: startPage, y },
    );

    const goTo = (page: number) => {
      while (doc.bufferedPageRange().count <= page) doc.addPage();
      doc.switchToPage(page);
    };
    const drawPhotoRow = (row: PdfPhoto[], rowY: number) => {
      row.forEach((p, i) => {
        const box = photoBox(p);
        const x = MARGIN_X + i * (PHOTO_W + PHOTO_GAP);
        doc.image(Buffer.from(p.bytes), x, rowY, { width: box.w, height: box.h });
      });
    };

    prepared.forEach((p, i) => {
      const at = placements[i]!;
      goTo(at.head.page);
      let by = at.head.y;
      doc.moveTo(MARGIN_X, by).lineTo(MARGIN_X + CONTENT_W, by).lineWidth(0.5).strokeColor(LINE).stroke();
      by += 8;
      text(p.title, MARGIN_X, by, { font: "bold", size: 11 });
      by += p.titleH + 4;
      text(`완성 ${formatDuration(p.r.durationSeconds)}`, MARGIN_X, by, { size: 10 });
      by += 14;
      if (p.memo) {
        text(p.memo, MARGIN_X, by, { size: 10, color: MUTED });
        by += p.memoH;
      }
      if (p.rows[0]) drawPhotoRow(p.rows[0], by + ROW_GAP);
      p.rows.slice(1).forEach((row, ri) => {
        const rowAt = at.rows[ri]!;
        goTo(rowAt.page);
        drawPhotoRow(row, rowAt.y + ROW_GAP);
      });
    });
  }

  // 머리·꼬리(모든 쪽)
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    text(input.academyName, MARGIN_X, HEADER_Y, { size: 8.5, color: MUTED });
    text(`${input.studentName} · ${input.monthLabel}`, MARGIN_X, HEADER_Y, { size: 8.5, color: MUTED, align: "right" });
    text(`${i + 1} / ${range.count}`, MARGIN_X, FOOTER_Y, { size: 8.5, color: MUTED, align: "center" });
  }

  doc.end();
  return done;
}
