import { z } from "zod";

/**
 * 업데이트 게시판 입력 검증(2026-12-08). Next.js 모듈을 import하지 않아 테스트에서도 씁니다.
 * 화면 문구와 DB 값을 같은 목록에서 만들어, 서버가 목록 밖의 값을 받지 않습니다.
 */

export const UPDATE_TYPES = {
  feature: "기능 추가",
  improvement: "기능 개선",
  fix: "버그 수정",
  policy: "운영 정책 변경",
} as const;
export type UpdateType = keyof typeof UPDATE_TYPES;
const TYPE_KEYS = Object.keys(UPDATE_TYPES) as [UpdateType, ...UpdateType[]];

/** 대상 페이지(고정 목록, 사용자 결정). 비어 있으면 전체 서비스입니다. */
export const UPDATE_TARGETS = {
  today: "오늘 수업",
  classes: "반",
  students: "학생",
  teachers: "강사 계정",
  audit: "변경 기록",
  updates: "업데이트 게시판",
  student: "학생 화면",
  guardian: "보호자 화면",
} as const;
export type UpdateTarget = keyof typeof UPDATE_TARGETS;
const TARGET_KEYS = Object.keys(UPDATE_TARGETS) as [UpdateTarget, ...UpdateTarget[]];

export const UPDATE_TITLE_MAX = 100;
export const UPDATE_BODY_MAX = 5000;
export const UPDATE_VERSION_MAX = 20;

/** `YYYY-MM-DD` 형식이면서 실제로 있는 날짜(2026-02-30 같은 값은 거부). KST 달력 날짜 그대로 다룹니다. */
export function isRealDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((v) => (v === "" ? null : v));

export const updateSchema = z.object({
  title: z.string().trim().min(1, "제목을 입력하세요.").max(UPDATE_TITLE_MAX, `제목은 ${UPDATE_TITLE_MAX}자까지 쓸 수 있습니다.`),
  body: z.string().trim().min(1, "변경 내용을 입력하세요.").max(UPDATE_BODY_MAX, `변경 내용은 ${UPDATE_BODY_MAX}자까지 쓸 수 있습니다.`),
  changeType: z.enum(TYPE_KEYS, "변경 유형을 고르세요."),
  version: optionalText(UPDATE_VERSION_MAX, `버전은 ${UPDATE_VERSION_MAX}자까지 쓸 수 있습니다.`),
  appliedOn: z.string().refine(isRealDate, "적용일을 날짜로 입력하세요."),
  targetPage: z
    .string()
    .transform((v) => (v === "" ? null : v))
    .pipe(z.enum(TARGET_KEYS, "목록에 없는 대상 페이지입니다.").nullable()),
});
export type UpdateInput = z.infer<typeof updateSchema>;
