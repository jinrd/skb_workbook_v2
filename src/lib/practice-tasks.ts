import "server-only";
import type { Transaction } from "kysely";
import { writeAuditLog, type AuditActor } from "./audit-log";
import { db } from "./db";
import type { DB } from "./db-types";
import type { MoveDirection } from "./task-schemas";

/**
 * 반별 연습 과제. 권한(관리자 또는 그 반 담당 강사)은 부르기 전에 requireClassAccess로 확인하세요.
 * 과제는 지우지 않고 숨기기만 합니다. 기록은 과제 id로 묶습니다(이름이 바뀌어도 같은 과제).
 * 바꾸는 작업은 모두 반 행을 잠근 트랜잭션 안에서 반이 있는지·보관됐는지·과제가 이 반 것인지 확인합니다.
 */

export type PracticeTask = {
  id: string;
  name: string;
  hiddenAt: Date | null;
};

export type TaskList = {
  /** 학생 제출 화면에 보이는 과제(정한 순서) */
  active: PracticeTask[];
  /** 숨긴 과제(최근 숨긴 순) */
  hidden: PracticeTask[];
};

export async function listTasks(classId: string): Promise<TaskList> {
  const rows = await db()
    .selectFrom("practice_tasks")
    .select(["id", "name", "hiddenAt"])
    .where("classId", "=", classId)
    .orderBy("sortOrder")
    .orderBy("id")
    .execute();
  return {
    active: rows.filter((t) => t.hiddenAt === null),
    hidden: rows
      .filter((t) => t.hiddenAt !== null)
      .sort((a, b) => b.hiddenAt!.getTime() - a.hiddenAt!.getTime()),
  };
}

type ClassLock = "ok" | "archived" | "missing";

/** 반 행을 잠그고(FOR UPDATE) 보관 여부를 봅니다. 과제를 바꾸는 작업이 반마다 하나씩 돌게 합니다. */
async function lockClass(trx: Transaction<DB>, classId: string): Promise<ClassLock> {
  const cls = await trx
    .selectFrom("classes")
    .select("archivedAt")
    .where("id", "=", classId)
    .forUpdate()
    .executeTakeFirst();
  if (!cls) return "missing";
  // 보관된 반은 읽기 전용입니다(permissions.md).
  return cls.archivedAt === null ? "ok" : "archived";
}

/** 이 반에서 같은 이름의 과제(숨긴 것 포함) */
async function findByName(trx: Transaction<DB>, classId: string, name: string) {
  return trx
    .selectFrom("practice_tasks")
    .select(["id", "hiddenAt"])
    .where("classId", "=", classId)
    .where("name", "=", name)
    .executeTakeFirst();
}

/** 이 반 과제 중 가장 뒤 순서 + 1 */
async function nextSortOrder(trx: Transaction<DB>, classId: string): Promise<number> {
  const row = await trx
    .selectFrom("practice_tasks")
    .select((eb) => eb.fn.max("sortOrder").as("max"))
    .where("classId", "=", classId)
    .executeTakeFirst();
  return (row?.max ?? 0) + 1;
}

/** 이 반의 과제를 잠그고 가져옵니다. 다른 반 과제 id면 undefined */
async function getTask(trx: Transaction<DB>, classId: string, taskId: string) {
  return trx
    .selectFrom("practice_tasks")
    .select(["id", "name", "hiddenAt"])
    .where("id", "=", taskId)
    .where("classId", "=", classId)
    .forUpdate()
    .executeTakeFirst();
}

/** name_taken: 보이는 과제와 겹침, name_hidden: 숨긴 과제와 겹침(다시 쓰기를 안내) */
type NameConflict = "name_taken" | "name_hidden";

export type AddTaskResult = "added" | NameConflict | "archived" | "missing";

/** 과제를 맨 아래에 더합니다. 이름은 정리된 값이어야 합니다(taskNameSchema). */
export async function addTask(
  classId: string,
  name: string,
  actor: AuditActor,
): Promise<AddTaskResult> {
  return db()
    .transaction()
    .execute(async (trx) => {
      const lock = await lockClass(trx, classId);
      if (lock !== "ok") return lock;

      const same = await findByName(trx, classId, name);
      if (same) return same.hiddenAt === null ? "name_taken" : "name_hidden";

      const task = await trx
        .insertInto("practice_tasks")
        .values({ classId, name, sortOrder: await nextSortOrder(trx, classId) })
        .returning("id")
        .executeTakeFirstOrThrow();
      await writeAuditLog(trx, actor, {
        action: "class.task.add",
        classId,
        details: { taskId: task.id, name },
      });
      return "added";
    });
}

export type RenameTaskResult =
  | "renamed"
  | "unchanged"
  | NameConflict
  | "archived"
  | "missing";

/** 과제 이름을 바꿉니다. 지난 기록은 과제 id로 묶여 있어 새 이름으로 보입니다. */
export async function renameTask(
  classId: string,
  taskId: string,
  name: string,
  actor: AuditActor,
): Promise<RenameTaskResult> {
  return db()
    .transaction()
    .execute(async (trx) => {
      const lock = await lockClass(trx, classId);
      if (lock !== "ok") return lock;
      const task = await getTask(trx, classId, taskId);
      if (!task) return "missing";
      if (task.name === name) return "unchanged";

      const same = await findByName(trx, classId, name);
      if (same) return same.hiddenAt === null ? "name_taken" : "name_hidden";

      await trx
        .updateTable("practice_tasks")
        .set({ name, updatedAt: new Date() })
        .where("id", "=", taskId)
        .execute();
      await writeAuditLog(trx, actor, {
        action: "class.task.rename",
        classId,
        details: { taskId, from: task.name, to: name },
      });
      return "renamed";
    });
}

/**
 * 숨기거나(hidden=true) 다시 씁니다(false). 다시 쓰는 과제는 맨 아래로 갑니다.
 * 이미 그 상태면 "unchanged"(두 번 눌러도 기록이 두 번 남지 않음).
 */
export async function setTaskHidden(
  classId: string,
  taskId: string,
  hidden: boolean,
  actor: AuditActor,
): Promise<"changed" | "unchanged" | "archived" | "missing"> {
  return db()
    .transaction()
    .execute(async (trx) => {
      const lock = await lockClass(trx, classId);
      if (lock !== "ok") return lock;
      const task = await getTask(trx, classId, taskId);
      if (!task) return "missing";
      if ((task.hiddenAt !== null) === hidden) return "unchanged";

      await trx
        .updateTable("practice_tasks")
        .set(
          hidden
            ? { hiddenAt: new Date(), updatedAt: new Date() }
            : {
                hiddenAt: null,
                sortOrder: await nextSortOrder(trx, classId),
                updatedAt: new Date(),
              },
        )
        .where("id", "=", taskId)
        .execute();
      await writeAuditLog(trx, actor, {
        action: hidden ? "class.task.hide" : "class.task.unhide",
        classId,
        details: { taskId, name: task.name },
      });
      return "changed";
    });
}

/**
 * 보이는 과제 안에서 한 칸 위/아래로 옮깁니다. 맨 위에서 위로, 맨 아래에서 아래로는 "unchanged".
 * 옮긴 뒤 보이는 과제의 순서를 1부터 다시 매겨 값이 겹치거나 비어 있어도 바로잡습니다.
 * 순서 바꾸기는 감사 로그에 남기지 않습니다(2026-12-06 계획: 자주 바뀌고 기록 가치가 낮음).
 */
export async function moveTask(
  classId: string,
  taskId: string,
  direction: MoveDirection,
): Promise<"moved" | "unchanged" | "archived" | "missing"> {
  return db()
    .transaction()
    .execute(async (trx) => {
      const lock = await lockClass(trx, classId);
      if (lock !== "ok") return lock;

      const active = await trx
        .selectFrom("practice_tasks")
        .select(["id", "sortOrder"])
        .where("classId", "=", classId)
        .where("hiddenAt", "is", null)
        .orderBy("sortOrder")
        .orderBy("id")
        .execute();
      const index = active.findIndex((t) => t.id === taskId);
      if (index === -1) return "missing";
      const target = direction === "up" ? index - 1 : index + 1;
      if (target < 0 || target >= active.length) return "unchanged";

      const ordered = [...active];
      [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
      for (const [i, task] of ordered.entries()) {
        if (task.sortOrder !== i + 1) {
          await trx
            .updateTable("practice_tasks")
            .set({ sortOrder: i + 1 })
            .where("id", "=", task.id)
            .execute();
        }
      }
      return "moved";
    });
}
