import "server-only";
import { writeAuditLog, type AuditActor } from "./audit-log";
import { db } from "./db";

/** 담당 강사 한 명. 화면에는 이름만 보여 줍니다(아이디는 보이지 않음). */
export type ClassTeacher = {
  userId: string;
  name: string;
  /** 정지된 계정이면 true. 담당은 그대로 두고 화면에 "정지됨"으로 보입니다. */
  suspended: boolean;
};

/**
 * 반의 담당 강사 목록(이름순). 반이 없으면 빈 목록입니다.
 * 권한은 확인하지 않습니다. 부르기 전에 requireClassAccess로 확인하세요.
 */
export async function listClassTeachers(
  classId: string,
): Promise<ClassTeacher[]> {
  return db()
    .selectFrom("class_teachers")
    .innerJoin("user", "user.id", "class_teachers.userId")
    .select(["user.id as userId", "user.name", "user.banned as suspended"])
    .where("class_teachers.classId", "=", classId)
    .orderBy("user.name")
    .orderBy("user.id")
    .execute();
}

/**
 * 이 반에 새로 지정할 수 있는 강사(이름순): 역할이 강사(user)이고, 정지되지 않았고,
 * 아직 이 반을 맡지 않은 계정입니다. 관리자는 모든 반에 접근하므로 지정 대상이 아닙니다.
 * 권한은 확인하지 않습니다. 관리자 화면에서만 부르세요.
 */
export async function listAssignableTeachers(
  classId: string,
): Promise<ClassTeacher[]> {
  return db()
    .selectFrom("user")
    .select(["user.id as userId", "user.name", "user.banned as suspended"])
    .where("user.role", "=", "user")
    .where("user.banned", "=", false)
    .where((eb) =>
      eb.not(
        eb.exists(
          eb
            .selectFrom("class_teachers")
            .select("class_teachers.userId")
            .whereRef("class_teachers.userId", "=", "user.id")
            .where("class_teachers.classId", "=", classId),
        ),
      ),
    )
    .orderBy("user.name")
    .orderBy("user.id")
    .execute();
}

/**
 * 강사를 담당으로 지정하고 감사 로그를 남깁니다(한 트랜잭션).
 * 지정할 수 있는 강사(역할 user, 정지 아님)인지 서버에서 다시 확인합니다. 화면의 선택 목록을 믿지 않습니다.
 * 결과: "added" 새로 지정함 / "already" 이미 담당 / "unavailable" 없는·관리자·정지된 계정
 * 권한과 반 존재는 부르기 전에 확인하세요.
 */
export async function assignTeacher(
  classId: string,
  userId: string,
  actor: AuditActor,
): Promise<"added" | "already" | "unavailable"> {
  return db()
    .transaction()
    .execute(async (trx) => {
      // FOR SHARE: 지정하는 동안 이 계정의 역할·정지 상태가 바뀌지 않게 잠급니다.
      const teacher = await trx
        .selectFrom("user")
        .select(["id", "name"])
        .where("id", "=", userId)
        .where("role", "=", "user")
        .where("banned", "=", false)
        .forShare()
        .executeTakeFirst();

      if (!teacher) {
        const existing = await trx
          .selectFrom("class_teachers")
          .select("userId")
          .where("classId", "=", classId)
          .where("userId", "=", userId)
          .executeTakeFirst();
        return existing ? "already" : "unavailable";
      }

      // 같은 요청이 두 번 와도(두 번 누름) 오류 없이 넘어가고, 기록도 한 번만 남깁니다.
      const inserted = await trx
        .insertInto("class_teachers")
        .values({ classId, userId: teacher.id })
        .onConflict((oc) => oc.columns(["classId", "userId"]).doNothing())
        .returning("userId")
        .executeTakeFirst();
      if (!inserted) return "already";

      await writeAuditLog(trx, actor, {
        action: "class.teacher.assign",
        classId,
        details: { teacherId: teacher.id, teacherName: teacher.name },
      });
      return "added";
    });
}

/**
 * 담당에서 해제하고 감사 로그를 남깁니다(한 트랜잭션). 해제한 행이 있으면 true.
 * 권한은 부르기 전에 확인하세요.
 */
export async function removeTeacher(
  classId: string,
  userId: string,
  actor: AuditActor,
): Promise<boolean> {
  return db()
    .transaction()
    .execute(async (trx) => {
      const removed = await trx
        .deleteFrom("class_teachers")
        .where("classId", "=", classId)
        .where("userId", "=", userId)
        .returning("userId")
        .executeTakeFirst();
      if (!removed) return false;

      const teacher = await trx
        .selectFrom("user")
        .select("name")
        .where("id", "=", userId)
        .executeTakeFirst();
      await writeAuditLog(trx, actor, {
        action: "class.teacher.remove",
        classId,
        details: { teacherId: userId, teacherName: teacher?.name ?? "" },
      });
      return true;
    });
}
