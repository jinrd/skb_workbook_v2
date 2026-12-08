import { z } from "zod";

/**
 * 강사 계정 입력 검증. 화면의 Server Action과 관리 스크립트가 같은 규칙을 씁니다.
 * Next.js 모듈을 import하지 않아서 테스트와 스크립트(tsx)에서도 쓸 수 있습니다.
 */

/** 아이디 길이. Better Auth username 플러그인의 기본 규칙(3~30자)과 같습니다. */
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 30;
/** 비밀번호 길이. Better Auth 기본 제한(8~128자)과 같습니다. */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;
export const STAFF_NAME_MAX = 30;

/**
 * 로그인 아이디. Better Auth는 로그인할 때 아이디를 소문자로 바꿔 찾으므로 저장도 소문자로 합니다.
 * 소문자로 바꾸기 전에 형식을 보고, 바꾼 값을 돌려줍니다.
 */
export const usernameSchema = z
  .string()
  .trim()
  .min(1, "아이디를 입력하세요.")
  .regex(
    new RegExp(`^[a-zA-Z0-9_.]{${USERNAME_MIN},${USERNAME_MAX}}$`),
    `아이디는 ${USERNAME_MIN}~${USERNAME_MAX}자의 영문, 숫자, _, . 만 쓸 수 있습니다.`,
  )
  .transform((value) => value.toLowerCase());

/** 비밀번호는 앞뒤 공백도 그대로 씁니다(trim하지 않음). */
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `비밀번호는 ${PASSWORD_MIN}자 이상이어야 합니다.`)
  .max(PASSWORD_MAX, `비밀번호는 ${PASSWORD_MAX}자까지 쓸 수 있습니다.`);

export const staffNameSchema = z
  .string()
  .trim()
  .min(1, "이름을 입력하세요.")
  .max(STAFF_NAME_MAX, `이름은 ${STAFF_NAME_MAX}자까지 쓸 수 있습니다.`);

/** 강사 추가 폼 */
export const createTeacherSchema = z.object({
  name: staffNameSchema,
  username: usernameSchema,
  password: passwordSchema,
});
export type CreateTeacherInput = z.infer<typeof createTeacherSchema>;

/** 비밀번호 재설정 폼 */
export const resetPasswordSchema = z.object({ password: passwordSchema });
