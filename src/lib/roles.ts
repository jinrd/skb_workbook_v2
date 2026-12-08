import { z } from "zod";

/**
 * 강사·관리자 역할. DB의 user_role_check와 같은 값입니다.
 * 'admin' = 원장, 'user' = 강사
 *
 * Next.js 모듈을 import하지 않아서 스크립트(tsx)에서도 쓸 수 있습니다.
 */
export const staffRoleSchema = z.enum(["admin", "user"]);
export type StaffRole = z.infer<typeof staffRoleSchema>;
