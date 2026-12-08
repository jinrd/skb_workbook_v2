import "server-only";
import { sql } from "kysely";
import { writeAuditLog } from "./audit-log";
import type { StaffSession } from "./authz";
import { db } from "./db";
import type { UpdateInput } from "./update-schemas";

/**
 * 업데이트 게시판(2026-12-08). 읽기는 강사·관리자 모두, 쓰기는 관리자만입니다.
 * 이 파일은 권한을 확인하지 않습니다. 부르는 쪽(화면·서버 액션)이 requireStaff/requireAdmin을 먼저 거칩니다.
 */

export type UpdateRow = {
  id: string;
  title: string;
  body: string;
  changeType: string;
  version: string | null;
  /** KST 달력 날짜 `YYYY-MM-DD` */
  appliedOn: string;
  targetPage: string | null;
  authorName: string | null;
  createdAt: Date;
  updatedAt: Date;
};

function selectUpdates() {
  return db()
    .selectFrom("updates")
    .leftJoin("user", "user.id", "updates.createdBy")
    .select([
      "updates.id",
      "updates.title",
      "updates.body",
      "updates.changeType",
      "updates.version",
      // date를 JS Date로 읽으면 서버 시간대에 따라 하루가 밀립니다. 문자열로 읽습니다.
      sql<string>`"updates"."appliedOn"::text`.as("appliedOn"),
      "updates.targetPage",
      "user.name as authorName",
      "updates.createdAt",
      "updates.updatedAt",
    ]);
}

/** 적용일 최신순(같은 날은 새로 쓴 순). 글이 많지 않아 쪽 나누기는 하지 않습니다. */
export async function listUpdates(): Promise<UpdateRow[]> {
  return selectUpdates()
    .orderBy("updates.appliedOn", "desc")
    .orderBy("updates.createdAt", "desc")
    .execute();
}

export async function getUpdate(id: string): Promise<UpdateRow | null> {
  const row = await selectUpdates().where("updates.id", "=", id).executeTakeFirst();
  return row ?? null;
}

/** 이 계정이 아직 읽지 않은 새 글 수. 읽은 적이 없으면 모든 글입니다. 글을 고쳐도(updatedAt) 다시 새 글이 되지 않습니다. */
export async function countUnreadUpdates(userId: string): Promise<number> {
  const read = await db()
    .selectFrom("update_reads")
    .select("lastReadAt")
    .where("userId", "=", userId)
    .executeTakeFirst();
  const row = await db()
    .selectFrom("updates")
    .select((eb) => eb.fn.countAll<string>().as("count"))
    .$if(!!read, (qb) => qb.where("createdAt", ">", read!.lastReadAt))
    .executeTakeFirstOrThrow();
  return Number(row.count);
}

/** 지금까지의 글을 모두 읽음으로 둡니다(v1과 같은 방식: 목록을 열면 한꺼번에). */
export async function markUpdatesRead(userId: string): Promise<void> {
  await db()
    .insertInto("update_reads")
    .values({ userId, lastReadAt: new Date() })
    .onConflict((oc) => oc.column("userId").doUpdateSet({ lastReadAt: new Date() }))
    .execute();
}

/** 새 글을 씁니다. 글과 감사 로그가 한 트랜잭션입니다. */
export async function createUpdate(session: StaffSession, input: UpdateInput): Promise<{ id: string }> {
  return db()
    .transaction()
    .execute(async (trx) => {
      const row = await trx
        .insertInto("updates")
        .values({ ...input, createdBy: session.userId })
        .returning("id")
        .executeTakeFirstOrThrow();
      await writeAuditLog(trx, session, {
        action: "update.create",
        classId: null,
        details: { updateId: row.id, title: input.title },
      });
      return row;
    });
}

/** 글을 고칩니다. 없는 글이면 false.  */
export async function editUpdate(session: StaffSession, id: string, input: UpdateInput): Promise<boolean> {
  return db()
    .transaction()
    .execute(async (trx) => {
      const before = await trx.selectFrom("updates").select("id").where("id", "=", id).forUpdate().executeTakeFirst();
      if (!before) return false;
      await trx.updateTable("updates").set({ ...input, updatedAt: new Date() }).where("id", "=", id).execute();
      await writeAuditLog(trx, session, {
        action: "update.edit",
        classId: null,
        details: { updateId: id, title: input.title },
      });
      return true;
    });
}
