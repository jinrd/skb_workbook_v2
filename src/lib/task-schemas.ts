import { z } from "zod";
import { normalizeName } from "./names";

/** 연습 과제 입력 검증. Next.js 모듈을 import하지 않아 테스트에서도 씁니다. */

export const TASK_NAME_MAX = 40;

export const taskNameSchema = z
  .string()
  .transform(normalizeName)
  .pipe(
    z
      .string()
      .min(1, "과제 이름을 입력하세요.")
      .max(TASK_NAME_MAX, `과제 이름은 ${TASK_NAME_MAX}자까지 쓸 수 있습니다.`),
  );

/** 순서 바꾸기 방향 */
export const moveDirectionSchema = z.enum(["up", "down"]);
export type MoveDirection = z.infer<typeof moveDirectionSchema>;
