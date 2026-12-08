import { z } from "zod";

/** 반 설정 범위. DB classes 테이블의 CHECK 제약과 같은 값입니다. 기본값은 v1과 같습니다. */
export const CLASS_SETTING_LIMITS = {
  preEntryMinutes: {
    label: "입장 허용 시간(분)",
    min: 0,
    max: 120,
    default: 10,
  },
  gracePeriodMinutes: {
    label: "제출 유예 시간(분)",
    min: 0,
    max: 120,
    default: 10,
  },
  maxFilesPerSubmission: {
    label: "제출당 사진 개수",
    min: 1,
    max: 20,
    default: 5,
  },
  maxFileSizeMb: { label: "사진 1장 용량(MB)", min: 1, max: 50, default: 10 },
} as const;

type Limit = { label: string; min: number; max: number };

/** 폼 문자열을 정수로 바꿔 범위를 확인합니다. 빈 칸은 0이 아니라 오류입니다. */
function intField({ label, min, max }: Limit) {
  const message = `${label}: ${min}~${max} 사이의 정수로 입력하세요.`;
  return z
    .string()
    .trim()
    .min(1, message)
    .pipe(
      z.coerce
        .number<string>({ error: message })
        .int(message)
        .min(min, message)
        .max(max, message),
    );
}

/** 반 정보와 설정. 반 만들기와 반 수정이 같은 칸을 씁니다. */
export const classSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "반 이름을 입력하세요.")
    .max(50, "반 이름은 50자 이하로 입력하세요."),
  description: z
    .string()
    .trim()
    .max(200, "설명은 200자 이하로 입력하세요.")
    .transform((value) => (value === "" ? null : value)),
  preEntryMinutes: intField(CLASS_SETTING_LIMITS.preEntryMinutes),
  gracePeriodMinutes: intField(CLASS_SETTING_LIMITS.gracePeriodMinutes),
  maxFilesPerSubmission: intField(CLASS_SETTING_LIMITS.maxFilesPerSubmission),
  maxFileSizeMb: intField(CLASS_SETTING_LIMITS.maxFileSizeMb),
});

export type ClassInput = z.infer<typeof classSchema>;
