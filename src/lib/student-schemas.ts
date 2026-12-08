import { z } from "zod";
import { normalizeName } from "./names";

/**
 * 학생 입력 검증. 강사 화면과 (나중의) 학생 입장이 같은 규칙을 씁니다.
 * Next.js 모듈을 import하지 않아 테스트·스크립트에서도 씁니다.
 */

export const STUDENT_NAME_MAX = 30;
export const PIN_LENGTH = 4;

/** 학생 이름 정리(names.ts). 학생 입장 때 이름 찾기도 이 결과를 씁니다. */
export const normalizeStudentName = normalizeName;

export const studentNameSchema = z
  .string()
  .transform(normalizeStudentName)
  .pipe(
    z
      .string()
      .min(1, "이름을 입력하세요.")
      .max(STUDENT_NAME_MAX, `이름은 ${STUDENT_NAME_MAX}자까지 쓸 수 있습니다.`),
  );

/** 숫자 4자리(v1과 같음). 앞자리 0도 그대로 씁니다("0427"). */
export const pinSchema = z
  .string()
  .trim()
  .regex(new RegExp(`^\\d{${PIN_LENGTH}}$`), `PIN은 숫자 ${PIN_LENGTH}자리로 입력하세요.`);

/** 새 학생 등록 */
export const newStudentSchema = z.object({
  name: studentNameSchema,
  pin: pinSchema,
});
export type NewStudentInput = z.infer<typeof newStudentSchema>;
