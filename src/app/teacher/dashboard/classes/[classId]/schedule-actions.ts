"use server";
import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/authz";
import { addSchedules, removeSchedule } from "@/lib/class-schedules";
import { logger } from "@/lib/logger";
import { summarizeSlots } from "@/lib/schedule";
import { addScheduleSchema } from "@/lib/schedule-schemas";

type FieldName = "weekdays" | "startTime" | "endTime";

export type AddScheduleState = {
  fieldErrors: Partial<Record<FieldName, string[]>>;
  /** 칸 하나가 아닌 오류(겹침, 보관된 반) */
  error?: string;
  /** 실패했을 때 다시 채울 값 */
  values?: { weekdays: string[]; startTime: string; endTime: string };
};

const idSchema = z.string().min(1).max(64);

/**
 * 시간표를 추가합니다. 관리자만 합니다(2026-12-06 결정).
 * classId는 bind로 받지만 누구나 다른 값으로 직접 호출할 수 있으므로, 권한과 반 존재·보관 여부를
 * lib 함수가 트랜잭션 안에서 다시 확인합니다.
 */
export async function addScheduleAction(
  classId: string,
  _prevState: AddScheduleState,
  formData: FormData,
): Promise<AddScheduleState> {
  const session = await requireAdmin();
  if (!idSchema.safeParse(classId).success) notFound();

  const values = {
    weekdays: formData.getAll("weekdays").filter((v) => typeof v === "string"),
    startTime: String(formData.get("startTime") ?? ""),
    endTime: String(formData.get("endTime") ?? ""),
  };
  const parsed = addScheduleSchema.safeParse(values);
  if (!parsed.success) {
    return { values, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  const result = await addSchedules(classId, parsed.data, session);
  switch (result.status) {
    case "missing":
      notFound();
    case "archived":
      return {
        values,
        fieldErrors: {},
        error: "보관된 반은 시간표를 바꿀 수 없습니다.",
      };
    case "overlap":
      return {
        values,
        fieldErrors: {},
        error: `이미 있는 시간과 겹칩니다: ${summarizeSlots(result.conflicts)}. 겹치는 줄을 먼저 지우세요.`,
      };
    case "added":
      logger.info({ userId: session.userId, classId }, "시간표를 추가했습니다.");
      // 반 상세를 다시 그려 목록을 새로 받습니다. 폼은 key가 바뀌어 처음 상태로 돌아갑니다.
      refresh();
      return { fieldErrors: {} };
  }
}

/** 시간표 한 줄을 지웁니다. 다시 추가하면 되돌릴 수 있어 확인창을 띄우지 않습니다. 관리자만 합니다. */
export async function removeScheduleAction(
  classId: string,
  scheduleId: string,
): Promise<void> {
  const session = await requireAdmin();
  // bind로 넘긴 값도 직접 호출하면 아무 값이나 올 수 있습니다.
  if (!idSchema.safeParse(classId).success || !idSchema.safeParse(scheduleId).success) {
    notFound();
  }

  const result = await removeSchedule(classId, scheduleId, session);
  if (result === "removed") {
    logger.info(
      { userId: session.userId, classId, scheduleId },
      "시간표를 지웠습니다.",
    );
  }
  // 이미 지워졌거나 보관된 반이면 바꾸지 않고 화면만 다시 그립니다.
  refresh();
}
