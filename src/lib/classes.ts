import "server-only";
import type { StaffSession } from "./authz";
import { diffChanges, writeAuditLog, type AuditActor } from "./audit-log";
import type { ClassInput } from "./class-schemas";
import { randomBytes } from "node:crypto";
import { db } from "./db";

/** 반 목록 한 줄. 반을 열지 않고도 설정을 비교할 수 있게 설정 값도 함께 돌려줍니다. */
export type ClassListItem = {
  id: string;
  name: string;
  description: string | null;
  preEntryMinutes: number;
  gracePeriodMinutes: number;
  maxFilesPerSubmission: number;
  maxFileSizeMb: number;
  /** 보관한 시각. 운영 중이면 null */
  archivedAt: Date | null;
};

/** 반 목록에서 보는 쪽: 운영 중 또는 보관됨 */
export type ClassListView = "active" | "archived";

/** 반 정보와 설정. 설정은 학생이 입장·제출하는 순간에 확인합니다. */
export type ClassDetail = {
  id: string;
  name: string;
  description: string | null;
  preEntryMinutes: number;
  gracePeriodMinutes: number;
  maxFilesPerSubmission: number;
  maxFileSizeMb: number;
  archivedAt: Date | null;
  updatedAt: Date;
};

/** 관리자는 존재하는 모든 반, 강사는 담당 반만 접근할 수 있습니다. */
export async function canAccessClass(
  session: StaffSession,
  classId: string,
): Promise<boolean> {
  if (session.role === "admin") {
    const row = await db()
      .selectFrom("classes")
      .select("id")
      .where("id", "=", classId)
      .executeTakeFirst();
    return row !== undefined;
  }

  const row = await db()
    .selectFrom("class_teachers")
    .select("classId")
    .where("classId", "=", classId)
    .where("userId", "=", session.userId)
    .executeTakeFirst();
  return row !== undefined;
}

/**
 * 반 목록(이름순). view가 "active"면 운영 중, "archived"면 보관된 반입니다.
 * 강사에게는 담당 반만 돌려줍니다(보관된 담당 반도 읽기 전용으로 봅니다).
 */
export async function listClasses(
  session: StaffSession,
  view: ClassListView,
): Promise<ClassListItem[]> {
  return classesQuery(session)
    .select([
      "classes.id",
      "classes.name",
      "classes.description",
      "classes.preEntryMinutes",
      "classes.gracePeriodMinutes",
      "classes.maxFilesPerSubmission",
      "classes.maxFileSizeMb",
      "classes.archivedAt",
    ])
    .where("classes.archivedAt", view === "active" ? "is" : "is not", null)
    .orderBy("classes.name")
    .execute();
}

/** 운영 중인 반과 보관된 반의 개수. 목록 위 전환 칸에 씁니다. */
export async function countClasses(
  session: StaffSession,
): Promise<Record<ClassListView, number>> {
  const row = await classesQuery(session)
    .select((eb) => [
      eb.fn
        .countAll<string>()
        .filterWhere("classes.archivedAt", "is", null)
        .as("active"),
      eb.fn
        .countAll<string>()
        .filterWhere("classes.archivedAt", "is not", null)
        .as("archived"),
    ])
    .executeTakeFirstOrThrow();
  return { active: Number(row.active), archived: Number(row.archived) };
}

/** classes에서 시작하는 조회. 강사에게는 담당 반만 남깁니다. */
function classesQuery(session: StaffSession) {
  return db()
    .selectFrom("classes")
    .$if(session.role !== "admin", (qb) =>
      qb.where((eb) =>
        eb(
          "classes.id",
          "in",
          eb
            .selectFrom("class_teachers")
            .select("class_teachers.classId")
            .where("class_teachers.userId", "=", session.userId),
        ),
      ),
    );
}

/**
 * 반 정보와 설정을 돌려줍니다. 반이 없으면 undefined입니다.
 * 권한은 확인하지 않습니다. 부르기 전에 requireClassAccess로 확인하세요.
 */
export async function getClassDetail(
  classId: string,
): Promise<ClassDetail | undefined> {
  return db()
    .selectFrom("classes")
    .select([
      "id",
      "name",
      "description",
      "preEntryMinutes",
      "gracePeriodMinutes",
      "maxFilesPerSubmission",
      "maxFileSizeMb",
      "archivedAt",
      "updatedAt",
    ])
    .where("id", "=", classId)
    .executeTakeFirst();
}

/**
 * 반 정보와 설정을 고치고, 바뀐 칸의 전후 값을 감사 로그에 남깁니다(한 트랜잭션).
 * 결과: "updated" 고침 / "unchanged" 바뀐 값 없음 / "archived" 보관된 반이라 고치지 않음 / "missing" 반 없음
 * 권한은 부르기 전에 확인하세요.
 */
export async function updateClass(
  classId: string,
  input: ClassInput,
  actor: AuditActor,
): Promise<"updated" | "unchanged" | "archived" | "missing"> {
  return db()
    .transaction()
    .execute(async (trx) => {
      // FOR UPDATE: 비교하고 고치는 사이에 다른 저장이 끼어들지 않게 이 행을 잠급니다.
      const before = await trx
        .selectFrom("classes")
        .select([
          "name",
          "description",
          "preEntryMinutes",
          "gracePeriodMinutes",
          "maxFilesPerSubmission",
          "maxFileSizeMb",
          "archivedAt",
        ])
        .where("id", "=", classId)
        .forUpdate()
        .executeTakeFirst();
      if (!before) return "missing";
      // 보관된 반은 읽기 전용입니다. 해제한 뒤에 고칩니다(permissions.md).
      if (before.archivedAt !== null) return "archived";

      const keys = Object.keys(input) as (keyof ClassInput)[];
      const changes = diffChanges<ClassInput>(before, input, keys);
      if (Object.keys(changes).length === 0) return "unchanged";

      await trx
        .updateTable("classes")
        .set({ ...input, updatedAt: new Date() })
        .where("id", "=", classId)
        .execute();
      await writeAuditLog(trx, actor, {
        action: "class.update",
        classId,
        details: { changes },
      });
      return "updated";
    });
}

/**
 * 반을 보관하거나(archived = true) 보관을 해제합니다. 상태가 실제로 바뀐 때만 감사 로그를 남기고
 * true를 돌려줍니다. 이미 그 상태이거나 반이 없으면 false입니다(두 번 눌러도 기록은 한 번).
 * 반을 지우지 않으므로 출석·제출 기록은 그대로 남습니다. 권한은 부르기 전에 확인하세요.
 */
export async function setClassArchived(
  classId: string,
  archived: boolean,
  actor: AuditActor,
): Promise<boolean> {
  return db()
    .transaction()
    .execute(async (trx) => {
      const changed = await trx
        .updateTable("classes")
        .set({ archivedAt: archived ? new Date() : null, updatedAt: new Date() })
        .where("id", "=", classId)
        .where("archivedAt", archived ? "is" : "is not", null)
        .returning("id")
        .executeTakeFirst();
      if (!changed) return false;

      await writeAuditLog(trx, actor, {
        action: archived ? "class.archive" : "class.unarchive",
        classId,
        details: {},
      });
      return true;
    });
}

/** QR 입장 토큰. 추측할 수 없도록 32바이트(256비트) 난수를 URL에 안전한 문자로 씁니다. */
function newJoinToken(): string {
  return randomBytes(32).toString("base64url");
}

/** 반 QR에 넣을 입장 토큰. 권한은 부르기 전에 확인하세요(관리자 또는 담당 강사). */
export async function getJoinToken(classId: string): Promise<string | undefined> {
  const row = await db()
    .selectFrom("classes")
    .select("joinToken")
    .where("id", "=", classId)
    .executeTakeFirst();
  return row?.joinToken;
}

/**
 * 입장 토큰을 새로 만들어 예전 QR·주소로는 들어올 수 없게 합니다(관리자만, 부르기 전에 확인).
 * 이미 입장한 학생의 세션은 그대로입니다. 토큰 값은 감사 로그에 남기지 않습니다.
 */
export async function regenerateJoinToken(
  classId: string,
  actor: AuditActor,
): Promise<"regenerated" | "archived" | "missing"> {
  return db()
    .transaction()
    .execute(async (trx) => {
      const cls = await trx
        .selectFrom("classes")
        .select("archivedAt")
        .where("id", "=", classId)
        .forUpdate()
        .executeTakeFirst();
      if (!cls) return "missing";
      if (cls.archivedAt !== null) return "archived";
      await trx
        .updateTable("classes")
        .set({ joinToken: newJoinToken(), updatedAt: new Date() })
        .where("id", "=", classId)
        .execute();
      await writeAuditLog(trx, actor, {
        action: "class.join.regenerate",
        classId,
        details: {},
      });
      return "regenerated";
    });
}

/** 반을 만들고 감사 로그를 남긴 뒤(한 트랜잭션) 새 반 id를 돌려줍니다. */
export async function createClass(
  input: ClassInput,
  actor: AuditActor,
): Promise<string> {
  return db()
    .transaction()
    .execute(async (trx) => {
      const created = await trx
        .insertInto("classes")
        .values({ ...input, joinToken: newJoinToken() })
        .returning("id")
        .executeTakeFirstOrThrow();
      // 입장 토큰(joinToken)은 기록하지 않습니다. 입력한 값만 남깁니다.
      await writeAuditLog(trx, actor, {
        action: "class.create",
        classId: created.id,
        details: { values: { ...input } },
      });
      return created.id;
    });
}
