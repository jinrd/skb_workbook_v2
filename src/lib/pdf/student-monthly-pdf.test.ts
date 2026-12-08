import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildTrendCharts, type TrendInput } from "../duration-trend";
import { buildStudentMonthlyPdf, photoBox, type PdfRecord, type StudentMonthlyPdfInput } from "./student-monthly-pdf";

const fontDir = path.resolve(__dirname, "../../assets/fonts");
const fonts = {
  regular: readFileSync(path.join(fontDir, "Pretendard-Regular.otf")),
  bold: readFileSync(path.join(fontDir, "Pretendard-SemiBold.otf")),
};
// 1×1 JPEG(테스트용)
const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
  "base64",
);

const base: StudentMonthlyPdfInput = {
  academyName: "SKB 미용학원",
  studentName: "김민지",
  monthLabel: "2026년 12월",
  rangeText: "2026.12.01 ~ 2026.12.31",
  classLabel: "오전반",
  taskLabel: "전체",
  stats: [{ label: "커트 기본", count: 2, bestSeconds: 1385, firstSeconds: 1900, lastSeconds: 1385 }],
  trends: [],
  records: [],
  fonts,
};

/** 과제 n개, 과제마다 연습 times번(점점 빨라짐) */
function trendRows(tasks: number, times: number): TrendInput[] {
  return Array.from({ length: tasks }, (_, t) =>
    Array.from({ length: times }, (_, i) => ({
      id: `s${t}-${i}`,
      taskId: `t${t}`,
      taskName: `과제 ${t + 1}`,
      taskSortOrder: t,
      className: "오전반",
      // KST 12월 1일 10:00부터 하루씩
      submittedAt: new Date(Date.UTC(2026, 11, 1 + i, 1, 0)),
      durationSeconds: 1900 - i * 60,
    })),
  ).flat();
}

const record = (photos: number, ratio = 1): PdfRecord => ({
  submittedAt: new Date("2026-11-30T15:05:00Z"),
  className: "오전반",
  taskName: "커트 기본",
  durationSeconds: 1900,
  memo: "가이드 라인 잡기",
  photos: Array.from({ length: photos }, () => ({ bytes: JPEG, width: 400, height: Math.round(400 * ratio) })),
});

/** PDF의 쪽 수(쪽 객체 "/Type /Page" 개수, "/Pages"는 뺌) */
function pageCount(pdf: Buffer): number {
  return pdf.toString("latin1").match(/\/Type \/Page(?!s)/g)?.length ?? 0;
}

describe("photoBox", () => {
  it("가로 사진은 본문 절반 폭, 세로 사진은 높이 상한에 맞춰 비율 유지", () => {
    const wide = photoBox({ width: 400, height: 300 });
    expect(wide.w).toBeCloseTo(244.64, 1);
    expect(wide.h / wide.w).toBeCloseTo(0.75, 3);
    const tall = photoBox({ width: 300, height: 400 });
    expect(tall.h).toBe(230);
    expect(tall.h / tall.w).toBeCloseTo(4 / 3, 3);
  });
});

describe("buildStudentMonthlyPdf", () => {
  it("기록이 없으면 1쪽", async () => {
    const pdf = await buildStudentMonthlyPdf(base);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pageCount(pdf)).toBe(1);
  });

  it("세로 사진 6장(3줄)짜리 기록 3개는 여러 쪽으로 나뉜다", async () => {
    const pdf = await buildStudentMonthlyPdf({ ...base, records: [record(6, 1.5), record(6, 1.5), record(6, 1.5)] });
    // 한 기록 ≈ 글 60 + 사진 줄 3 × 238 ≈ 774pt, 본문 높이 ≈ 718pt
    expect(pageCount(pdf)).toBeGreaterThanOrEqual(4);
  });

  it("글꼴은 부분집합으로 들어가 파일이 작다", async () => {
    const pdf = await buildStudentMonthlyPdf({ ...base, records: [record(2)] });
    expect(pdf.byteLength).toBeLessThan(200_000);
  });

  it("추이 차트가 들어가고, 과제가 많으면 쪽이 늘어난다", async () => {
    const one = await buildStudentMonthlyPdf({ ...base, trends: buildTrendCharts(trendRows(2, 5), false) });
    expect(pageCount(one)).toBe(1);
    // 한 줄(2칸) ≈ 130pt. 과제 12개 = 6줄 ≈ 890pt라 1쪽에 다 못 들어감
    const many = await buildStudentMonthlyPdf({ ...base, trends: buildTrendCharts(trendRows(12, 3), false) });
    expect(pageCount(many)).toBeGreaterThanOrEqual(2);
  });

  it("연습이 한 번뿐인 과제와 점이 많은 과제(선만)도 그린다", async () => {
    const trends = buildTrendCharts([...trendRows(1, 1), ...trendRows(2, 31).filter((r) => r.taskId === "t1")], false);
    expect(trends.map((t) => [t.points.length, t.showDots])).toEqual([
      [1, true],
      [31, false],
    ]);
    const pdf = await buildStudentMonthlyPdf({ ...base, trends });
    expect(pageCount(pdf)).toBe(1);
  });
});
