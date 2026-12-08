"use server";
import { notFound, redirect } from "next/navigation";
import { logger } from "@/lib/logger";
import { enterClass, joinTokenSchema } from "@/lib/student-entry";
import { pinSchema, studentNameSchema } from "@/lib/student-schemas";
import { setStudentCookie } from "@/lib/student-session";
import { formatKstTime } from "@/lib/time";

/**
 * 학생 입장. 로그인하지 않은 누구나 부를 수 있는 Server Action이라,
 * 토큰·이름·PIN을 모두 서버에서 다시 검증하고 반·시간·명단·PIN 잠금은 lib가 확인합니다.
 * 로그에는 이름과 PIN을 남기지 않습니다(id만).
 */

export type EnterState = {
  /** 다시 채울 이름. PIN은 돌려보내지 않습니다(화면에 남기지 않음). */
  name?: string;
  error?: string;
};

const INVALID = "이름 또는 PIN이 맞지 않습니다.";

export async function enterAction(
  joinToken: string,
  _prev: EnterState,
  formData: FormData,
): Promise<EnterState> {
  if (!joinTokenSchema.safeParse(joinToken).success) notFound();

  const rawName = String(formData.get("name") ?? "");
  const name = studentNameSchema.safeParse(rawName);
  const pin = pinSchema.safeParse(String(formData.get("pin") ?? ""));
  if (!name.success) return { name: rawName, error: "이름을 입력하세요." };
  if (!pin.success) return { name: rawName, error: "PIN은 숫자 4자리로 입력하세요." };

  const result = await enterClass(joinToken, name.data, pin.data, new Date());
  switch (result.status) {
    case "missing":
      notFound();
    case "closed":
      return {
        name: rawName,
        error: "지금은 입장 시간이 아닙니다. 화면을 새로 고쳐 수업 시간을 확인하세요.",
      };
    case "invalid":
      return { name: rawName, error: INVALID };
    case "locked":
      logger.warn({ studentId: result.studentId }, "PIN을 여러 번 틀려 입장을 잠갔습니다.");
      return {
        name: rawName,
        error: `PIN을 여러 번 틀렸습니다. ${formatKstTime(result.until)}부터 다시 입장할 수 있습니다. 급하면 강사에게 PIN 재설정을 부탁하세요.`,
      };
    case "entered":
      logger.info({ studentId: result.studentId, classId: result.classId }, "학생이 입장했습니다.");
      await setStudentCookie(result.token, result.expiresAt);
      redirect("/student");
  }
}
