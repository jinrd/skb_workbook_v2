import "server-only";
import { writeAuditLog, type AuditActor } from "./audit-log";
import { db } from "./db";
import {
  slotsOverlap,
  sortSlots,
  summarizeSlots,
  type ScheduleSlot,
} from "./schedule";
import type { AddScheduleInput } from "./schedule-schemas";

/** 시간표 한 줄 */
export type ClassSchedule = ScheduleSlot & { id: string };

/**
 * 반 하나의 시간표(월요일부터 요일·시각 순).
 * 권한은 확인하지 않습니다. 부르기 전에 requireClassAccess로 확인하세요.
 */
export async function listClassSchedules(
  classId: string,
): Promise<ClassSchedule[]> {
  const rows = await db()
    .selectFrom("class_schedules")
    .select(["id", "weekday", "startMinute", "endMinute"])
    .where("classId", "=", classId)
    .execute();
  return sortSlots(rows);
}

/**
 * 여러 반의 시간표 요약("월·수 19:00–21:00"). 반 목록에서 씁니다. 시간표가 없는 반은 빠집니다.
 * classIds는 이미 권한으로 걸러진 목록이어야 합니다.
 */
export async function summarizeSchedules(
  classIds: string[],
): Promise<Map<string, string>> {
  if (classIds.length === 0) return new Map();
  const rows = await db()
    .selectFrom("class_schedules")
    .select(["classId", "weekday", "startMinute", "endMinute"])
    .where("classId", "in", classIds)
    .execute();

  const byClass = new Map<string, ScheduleSlot[]>();
  for (const row of rows) {
    const list = byClass.get(row.classId) ?? [];
    list.push(row);
    byClass.set(row.classId, list);
  }
  return new Map(
    [...byClass.entries()].map(([id, slots]) => [id, summarizeSlots(slots)]),
  );
}

export type AddScheduleResult =
  | { status: "added" }
  | { status: "overlap"; conflicts: ScheduleSlot[] }
  | { status: "archived" }
  | { status: "missing" };

/**
 * 고른 요일마다 같은 시간대를 한 줄씩 추가하고 감사 로그를 한 건 남깁니다(한 트랜잭션).
 * 같은 요일의 기존 시간대와 겹치면 아무것도 추가하지 않습니다(일부만 들어가지 않음).
 * 반 행을 FOR UPDATE로 잠가, 동시에 두 번 추가해도 겹침 검사를 지나치지 않게 합니다.
 * 권한은 부르기 전에 확인하세요(관리자만).
 */
export async function addSchedules(
  classId: string,
  input: AddScheduleInput,
  actor: AuditActor,
): Promise<AddScheduleResult> {
  return db()
    .transaction()
    .execute(async (trx) => {
      const cls = await trx
        .selectFrom("classes")
        .select(["archivedAt"])
        .where("id", "=", classId)
        .forUpdate()
        .executeTakeFirst();
      if (!cls) return { status: "missing" };
      // 보관된 반은 읽기 전용입니다(permissions.md).
      if (cls.archivedAt !== null) return { status: "archived" };

      const existing = await trx
        .selectFrom("class_schedules")
        .select(["weekday", "startMinute", "endMinute"])
        .where("classId", "=", classId)
        .where("weekday", "in", input.weekdays)
        .execute();

      const newSlots: ScheduleSlot[] = input.weekdays.map((weekday) => ({
        weekday,
        startMinute: input.startTime,
        endMinute: input.endTime,
      }));
      const conflicts = existing.filter((old) =>
        newSlots.some((slot) => slotsOverlap(old, slot)),
      );
      if (conflicts.length > 0) {
        return { status: "overlap", conflicts: sortSlots(conflicts) };
      }

      await trx
        .insertInto("class_schedules")
        .values(newSlots.map((slot) => ({ classId, ...slot })))
        .execute();
      await writeAuditLog(trx, actor, {
        action: "class.schedule.add",
        classId,
        details: { slots: newSlots },
      });
      await trx
        .updateTable("classes")
        .set({ updatedAt: new Date() })
        .where("id", "=", classId)
        .execute();
      return { status: "added" };
    });
}

/**
 * 시간표 한 줄을 지우고 감사 로그를 남깁니다(한 트랜잭션).
 * 결과: "removed" / "archived" 보관된 반 / "missing" 반이나 줄이 없음(이미 지워짐 포함)
 * 지난 제출·출석 기록에는 영향이 없습니다(기록은 시각을 그대로 저장).
 */
export async function removeSchedule(
  classId: string,
  scheduleId: string,
  actor: AuditActor,
): Promise<"removed" | "archived" | "missing"> {
  return db()
    .transaction()
    .execute(async (trx) => {
      const cls = await trx
        .selectFrom("classes")
        .select(["archivedAt"])
        .where("id", "=", classId)
        .forUpdate()
        .executeTakeFirst();
      if (!cls) return "missing";
      if (cls.archivedAt !== null) return "archived";

      // classId 조건을 함께 걸어, 다른 반의 줄 id로는 지울 수 없게 합니다.
      const removed = await trx
        .deleteFrom("class_schedules")
        .where("id", "=", scheduleId)
        .where("classId", "=", classId)
        .returning(["weekday", "startMinute", "endMinute"])
        .executeTakeFirst();
      if (!removed) return "missing";

      await writeAuditLog(trx, actor, {
        action: "class.schedule.remove",
        classId,
        details: { slots: [removed] },
      });
      await trx
        .updateTable("classes")
        .set({ updatedAt: new Date() })
        .where("id", "=", classId)
        .execute();
      return "removed";
    });
}

