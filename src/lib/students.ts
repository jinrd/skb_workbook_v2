import "server-only";
import type { Kysely, Transaction } from "kysely";
import type { StaffSession } from "./authz";
import { writeAuditLog, type AuditActor } from "./audit-log";
import { db } from "./db";
import type { DB } from "./db-types";
import { hashPassword } from "./password";
import type { NewStudentInput } from "./student-schemas";

/**
 * 반 명단과 학생 PIN. 권한(관리자 또는 그 반 담당 강사)은 부르기 전에 requireClassAccess로 확인하세요.
 * 학생은 지우지 않고 반에서 빼기만 합니다(removedAt). 감사 로그에는 학생 이름을 넣지 않고 id만 남깁니다.
 */

export type RosterStudent = {
  studentId: string;
  name: string;
  enrolledAt: Date;
};

/** 다른 반에서 불러올 수 있는 학생. 동명이인을 구분하도록 지금 등록된 반 이름을 함께 줍니다. */
export type ImportCandidate = {
  studentId: string;
  name: string;
  classNames: string[];
};

const byName = <T extends { name: string }>(a: T, b: T) =>
  a.name.localeCompare(b.name, "ko");

/** 지금 이 반에 등록된 학생(이름순) */
export async function listRoster(classId: string): Promise<RosterStudent[]> {
  const rows = await db()
    .selectFrom("class_students")
    .innerJoin("students", "students.id", "class_students.studentId")
    .select([
      "students.id as studentId",
      "students.name",
      "class_students.enrolledAt",
    ])
    .where("class_students.classId", "=", classId)
    .where("class_students.removedAt", "is", null)
    .execute();
  return rows.sort(byName);
}

/**
 * 세션이 볼 수 있는 다른 학생 중 이 반에 지금 없는 학생.
 * 관리자: 모든 학생. 강사: 자기가 담당하는 반에 지금 등록된 학생만(다른 반 학생은 보이지 않음).
 */
export async function listImportCandidates(
  session: StaffSession,
  classId: string,
): Promise<ImportCandidate[]> {
  const rows = await scopedStudents(db(), session)
    .leftJoin("class_students as current", (join) =>
      join
        .onRef("current.studentId", "=", "students.id")
        .on("current.removedAt", "is", null),
    )
    .leftJoin("classes", "classes.id", "current.classId")
    .select([
      "students.id as studentId",
      "students.name",
      "classes.name as className",
    ])
    .where((eb) =>
      eb.not(
        eb.exists(
          eb
            .selectFrom("class_students as here")
            .select("here.studentId")
            .whereRef("here.studentId", "=", "students.id")
            .where("here.classId", "=", classId)
            .where("here.removedAt", "is", null),
        ),
      ),
    )
    .execute();

  const map = new Map<string, ImportCandidate>();
  for (const row of rows) {
    const item = map.get(row.studentId) ?? {
      studentId: row.studentId,
      name: row.name,
      classNames: [],
    };
    if (row.className && !item.classNames.includes(row.className)) {
      item.classNames.push(row.className);
    }
    map.set(row.studentId, item);
  }
  return [...map.values()].sort(byName);
}

/** 세션의 학생 범위: 관리자는 전체, 강사는 담당 반에 지금 등록된 학생 */
function scopedStudents(executor: Kysely<DB>, session: StaffSession) {
  const base = executor.selectFrom("students");
  if (session.role === "admin") return base;
  return base.where((eb) =>
    eb.exists(
      eb
        .selectFrom("class_students as mine")
        .innerJoin("class_teachers", "class_teachers.classId", "mine.classId")
        .select("mine.studentId")
        .whereRef("mine.studentId", "=", "students.id")
        .where("mine.removedAt", "is", null)
        .where("class_teachers.userId", "=", session.userId),
    ),
  );
}

type ClassLock = "ok" | "archived" | "missing";

/** 반 행을 잠그고(FOR UPDATE) 보관 여부를 봅니다. 명단을 바꾸는 작업이 한 번에 하나씩 돌게 합니다. */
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

/** 이 반에 지금 같은 이름의 학생이 있는지(같은 반 동명이인 금지, 2026-12-06 결정) */
async function nameTaken(
  trx: Transaction<DB>,
  classId: string,
  name: string,
  exceptStudentId?: string,
): Promise<boolean> {
  const row = await trx
    .selectFrom("class_students")
    .innerJoin("students", "students.id", "class_students.studentId")
    .select("students.id")
    .where("class_students.classId", "=", classId)
    .where("class_students.removedAt", "is", null)
    .where("students.name", "=", name)
    .$if(exceptStudentId !== undefined, (qb) =>
      qb.where("students.id", "!=", exceptStudentId!),
    )
    .executeTakeFirst();
  return row !== undefined;
}

export type AddStudentResult =
  | { status: "added"; studentId: string }
  | { status: "name_taken" | "archived" | "missing" };

/** 새 학생을 만들어 이 반에 등록하고 감사 로그를 남깁니다(한 트랜잭션). 이름은 정리된 값이어야 합니다. */
export async function addNewStudent(
  classId: string,
  input: NewStudentInput,
  actor: AuditActor,
): Promise<AddStudentResult> {
  // argon2는 느리므로 트랜잭션(반 잠금) 밖에서 미리 만듭니다.
  const pinHash = await hashPassword(input.pin);

  return db()
    .transaction()
    .execute(async (trx) => {
      const lock = await lockClass(trx, classId);
      if (lock !== "ok") return { status: lock };
      if (await nameTaken(trx, classId, input.name)) return { status: "name_taken" };

      const student = await trx
        .insertInto("students")
        .values({ name: input.name, pinHash })
        .returning("id")
        .executeTakeFirstOrThrow();
      await trx
        .insertInto("class_students")
        .values({ classId, studentId: student.id })
        .execute();
      await writeAuditLog(trx, actor, {
        action: "class.student.add",
        classId,
        details: { studentId: student.id, newStudent: true },
      });
      return { status: "added", studentId: student.id };
    });
}

export type EnrollResult =
  | { status: "added" }
  | { status: "already" | "name_taken" | "unavailable" | "archived" | "missing" };

/**
 * 이미 있는 학생을 이 반에 등록합니다(다른 반에서 불러오기, 또는 뺐던 학생 다시 넣기).
 * 학생이 세션의 범위 안인지 트랜잭션 안에서 다시 확인합니다. 화면의 선택 목록을 믿지 않습니다.
 */
export async function enrollExistingStudent(
  session: StaffSession,
  classId: string,
  studentId: string,
  actor: AuditActor,
): Promise<EnrollResult> {
  return db()
    .transaction()
    .execute(async (trx) => {
      const lock = await lockClass(trx, classId);
      if (lock !== "ok") return { status: lock };

      const student = await scopedStudents(trx, session)
        .select(["students.id", "students.name"])
        .where("students.id", "=", studentId)
        .executeTakeFirst();
      if (!student) return { status: "unavailable" };

      const current = await trx
        .selectFrom("class_students")
        .select("removedAt")
        .where("classId", "=", classId)
        .where("studentId", "=", studentId)
        .executeTakeFirst();
      if (current && current.removedAt === null) return { status: "already" };
      if (await nameTaken(trx, classId, student.name, studentId)) {
        return { status: "name_taken" };
      }

      // 뺐던 학생이면 같은 행을 되살리고 등록일을 새로 씁니다(언제 뺐는지는 감사 로그에 남아 있음).
      await trx
        .insertInto("class_students")
        .values({ classId, studentId })
        .onConflict((oc) =>
          oc
            .columns(["classId", "studentId"])
            .doUpdateSet({ removedAt: null, enrolledAt: new Date() }),
        )
        .execute();
      await writeAuditLog(trx, actor, {
        action: "class.student.add",
        classId,
        details: { studentId, newStudent: false },
      });
      return { status: "added" };
    });
}

/** 반에서 뺍니다(기록은 남음). 결과: "removed" / "archived" / "missing"(반이 없거나 지금 등록돼 있지 않음) */
export async function removeFromClass(
  classId: string,
  studentId: string,
  actor: AuditActor,
): Promise<"removed" | "archived" | "missing"> {
  return db()
    .transaction()
    .execute(async (trx) => {
      const lock = await lockClass(trx, classId);
      if (lock !== "ok") return lock;

      const removed = await trx
        .updateTable("class_students")
        .set({ removedAt: new Date() })
        .where("classId", "=", classId)
        .where("studentId", "=", studentId)
        .where("removedAt", "is", null)
        .returning("studentId")
        .executeTakeFirst();
      if (!removed) return "missing";

      await writeAuditLog(trx, actor, {
        action: "class.student.remove",
        classId,
        details: { studentId },
      });
      return "removed";
    });
}

/**
 * 학생 PIN을 다시 정합니다. 이 반에 지금 등록된 학생만 됩니다(담당 강사가 다른 반 학생을 바꾸지 못하게).
 * PIN은 학생마다 하나라 다른 반 입장에도 새 PIN을 씁니다.
 */
export async function resetStudentPin(
  classId: string,
  studentId: string,
  pin: string,
  actor: AuditActor,
): Promise<"reset" | "archived" | "missing"> {
  const pinHash = await hashPassword(pin);

  return db()
    .transaction()
    .execute(async (trx) => {
      const lock = await lockClass(trx, classId);
      if (lock !== "ok") return lock;

      const enrolled = await trx
        .selectFrom("class_students")
        .select("studentId")
        .where("classId", "=", classId)
        .where("studentId", "=", studentId)
        .where("removedAt", "is", null)
        .executeTakeFirst();
      if (!enrolled) return "missing";

      await trx
        .updateTable("students")
        // PIN을 다시 정하면 PIN 잠금도 풉니다(학생 입장의 시도 제한).
        .set({ pinHash, pinFailedCount: 0, pinLockedUntil: null, updatedAt: new Date() })
        .where("id", "=", studentId)
        .execute();
      await writeAuditLog(trx, actor, {
        action: "class.student.pin.reset",
        classId,
        details: { studentId },
      });
      return "reset";
    });
}
