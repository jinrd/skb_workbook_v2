import "server-only";
import { sql } from "kysely";
import { writeAuditLog, type AuditActor } from "./audit-log";
import { db } from "./db";
import { hashPassword } from "./password";
import { staffRoleSchema, type StaffRole } from "./roles";
import type { CreateTeacherInput } from "./staff-schemas";

/**
 * 강사 계정 관리(관리자 전용). 권한은 확인하지 않습니다. 부르기 전에 requireAdmin으로 확인하세요.
 *
 * Better Auth의 admin API(createUser, banUser, setUserPassword)를 부르지 않고 같은 테이블을 직접 씁니다.
 * Better Auth API는 자체 트랜잭션을 써서 감사 로그와 한 트랜잭션으로 묶을 수 없기 때문입니다(data-safety.md).
 * 테이블 모양은 Better Auth 1.7 admin 플러그인과 같게 맞춥니다.
 * - 계정: user 한 줄 + account 한 줄(providerId 'credential', accountId = user.id, password = argon2 해시)
 * - 정지: user.banned = true, 그 계정의 session을 모두 지움. 로그인은 admin 플러그인의 세션 생성 훅이 막습니다.
 * 화면에서는 "정지"라고 부르고, DB 칸 이름(banned)만 Better Auth를 따릅니다.
 */

export type StaffListItem = {
  userId: string;
  name: string;
  username: string | null;
  role: StaffRole;
  suspended: boolean;
  /** 담당 반 수(보관된 반 제외) */
  activeClassCount: number;
  createdAt: Date;
};

export type StaffClass = { id: string; name: string; archivedAt: Date | null };

export type StaffDetail = Omit<StaffListItem, "activeClassCount"> & {
  /** 담당 반. 운영 중인 반 먼저, 이름순 */
  classes: StaffClass[];
};

/** 역할 값이 DB CHECK 밖이면(있을 수 없지만) 강사로 보지 않고 관리자로 다뤄 바꿀 수 없게 합니다. */
function toRole(value: string): StaffRole {
  const parsed = staffRoleSchema.safeParse(value);
  return parsed.success ? parsed.data : "admin";
}

/** 강사·관리자 목록. 원장 → 사용 중인 강사 → 정지된 강사 순, 그 안에서 이름순입니다. */
export async function listStaff(): Promise<StaffListItem[]> {
  const rows = await db()
    .selectFrom("user")
    .select((eb) => [
      "user.id as userId",
      "user.name",
      "user.username",
      "user.role",
      "user.banned",
      "user.createdAt",
      eb
        .selectFrom("class_teachers")
        .innerJoin("classes", "classes.id", "class_teachers.classId")
        .select(eb.fn.countAll<string>().as("count"))
        .whereRef("class_teachers.userId", "=", "user.id")
        .where("classes.archivedAt", "is", null)
        .as("activeClassCount"),
    ])
    .orderBy(sql`case when "user"."role" = 'admin' then 0 else 1 end`)
    .orderBy("user.banned")
    .orderBy("user.name")
    .orderBy("user.id")
    .execute();

  return rows.map((row) => ({
    userId: row.userId,
    name: row.name,
    username: row.username,
    role: toRole(row.role),
    suspended: row.banned,
    // Postgres count는 bigint라 node-postgres가 문자열로 돌려줍니다.
    activeClassCount: Number(row.activeClassCount ?? 0),
    createdAt: row.createdAt,
  }));
}

/** 계정 한 명과 담당 반. 없으면 null */
export async function getStaff(userId: string): Promise<StaffDetail | null> {
  const user = await db()
    .selectFrom("user")
    .select(["id", "name", "username", "role", "banned", "createdAt"])
    .where("id", "=", userId)
    .executeTakeFirst();
  if (!user) return null;

  const classes = await db()
    .selectFrom("class_teachers")
    .innerJoin("classes", "classes.id", "class_teachers.classId")
    .select(["classes.id", "classes.name", "classes.archivedAt"])
    .where("class_teachers.userId", "=", userId)
    .orderBy(sql`"classes"."archivedAt" is not null`)
    .orderBy("classes.name")
    .orderBy("classes.id")
    .execute();

  return {
    userId: user.id,
    name: user.name,
    username: user.username,
    role: toRole(user.role),
    suspended: user.banned,
    createdAt: user.createdAt,
    classes,
  };
}

/** Postgres 고유 제약 위반(23505). 동시에 같은 아이디로 만들 때 확인 쿼리를 지나쳐도 여기서 잡습니다. */
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}

/**
 * 강사 계정(역할 user)을 만들고 감사 로그를 남깁니다(한 트랜잭션).
 * 관리자 계정은 화면에서 만들지 않습니다(2026-12-06 결정, 관리 스크립트로만).
 * 결과: 만든 계정 id, 또는 아이디가 이미 있으면 "username_taken"
 */
export async function createTeacher(
  input: CreateTeacherInput,
  actor: AuditActor,
): Promise<{ userId: string } | "username_taken"> {
  // 해시는 느리므로(argon2) 트랜잭션 밖에서 미리 만듭니다.
  const passwordHash = await hashPassword(input.password);

  try {
    return await db()
      .transaction()
      .execute(async (trx) => {
        const taken = await trx
          .selectFrom("user")
          .select("id")
          .where("username", "=", input.username)
          .executeTakeFirst();
        if (taken) return "username_taken" as const;

        const user = await trx
          .insertInto("user")
          .values({
            name: input.name,
            // v1 강사에는 이메일이 없지만 Better Auth는 email이 필수라 자리값을 넣습니다(관리 스크립트와 같음).
            email: `${input.username}@skb.local`,
            username: input.username,
            role: "user",
          })
          .returning("id")
          .executeTakeFirstOrThrow();

        await trx
          .insertInto("account")
          .values({
            accountId: user.id,
            providerId: "credential",
            userId: user.id,
            password: passwordHash,
          })
          .execute();

        await writeAuditLog(trx, actor, {
          action: "staff.create",
          classId: null,
          details: {
            teacherId: user.id,
            teacherName: input.name,
            username: input.username,
          },
        });
        return { userId: user.id };
      });
  } catch (error) {
    if (isUniqueViolation(error)) return "username_taken";
    throw error;
  }
}

/**
 * 강사 계정을 정지하거나 정지를 풉니다(한 트랜잭션, 감사 로그 포함).
 * 정지하면 그 계정의 로그인 세션을 모두 지워 다음 요청부터 바로 로그아웃됩니다.
 * 담당 반은 그대로 둡니다(2026-12-06 결정). 풀면 원래 담당 반을 다시 봅니다.
 * 관리자 계정은 바꾸지 않습니다(본인 정지도 여기서 막힘).
 * 결과: "changed" 바뀜 / "unchanged" 이미 그 상태 / "unavailable" 없는 계정이거나 관리자
 */
export async function setTeacherSuspended(
  userId: string,
  suspended: boolean,
  actor: AuditActor,
): Promise<"changed" | "unchanged" | "unavailable"> {
  return db()
    .transaction()
    .execute(async (trx) => {
      // 조건부 UPDATE: 지금 반대 상태인 강사일 때만 바꿉니다. 두 번 눌러도 기록은 한 번입니다.
      const updated = await trx
        .updateTable("user")
        .set({
          banned: suspended,
          banReason: null,
          banExpires: null,
          updatedAt: new Date(),
        })
        .where("id", "=", userId)
        .where("role", "=", "user")
        .where("banned", "=", !suspended)
        .returning(["id", "name"])
        .executeTakeFirst();

      if (!updated) {
        const exists = await trx
          .selectFrom("user")
          .select("id")
          .where("id", "=", userId)
          .where("role", "=", "user")
          .executeTakeFirst();
        return exists ? "unchanged" : "unavailable";
      }

      if (suspended) {
        await trx.deleteFrom("session").where("userId", "=", userId).execute();
      }

      await writeAuditLog(trx, actor, {
        action: suspended ? "staff.suspend" : "staff.unsuspend",
        classId: null,
        details: { teacherId: updated.id, teacherName: updated.name },
      });
      return "changed";
    });
}

/**
 * 강사 비밀번호를 새로 정하고 감사 로그를 남깁니다(한 트랜잭션).
 * 그 계정의 로그인 세션을 모두 지워, 예전 비밀번호로 들어와 있던 기기도 다시 로그인하게 합니다.
 * 관리자 계정은 바꾸지 않습니다. 결과: 바꿨으면 true, 없는 계정이거나 관리자면 false
 */
export async function resetTeacherPassword(
  userId: string,
  password: string,
  actor: AuditActor,
): Promise<boolean> {
  const passwordHash = await hashPassword(password);

  return db()
    .transaction()
    .execute(async (trx) => {
      // FOR UPDATE: 바꾸는 동안 역할이 바뀌지 않게 잠급니다.
      const teacher = await trx
        .selectFrom("user")
        .select(["id", "name"])
        .where("id", "=", userId)
        .where("role", "=", "user")
        .forUpdate()
        .executeTakeFirst();
      if (!teacher) return false;

      const updated = await trx
        .updateTable("account")
        .set({ password: passwordHash, updatedAt: new Date() })
        .where("userId", "=", userId)
        .where("providerId", "=", "credential")
        .returning("id")
        .executeTakeFirst();
      // 비밀번호 로그인 수단이 없던 계정이면 새로 만듭니다(Better Auth setUserPassword와 같음).
      if (!updated) {
        await trx
          .insertInto("account")
          .values({
            accountId: userId,
            providerId: "credential",
            userId,
            password: passwordHash,
          })
          .execute();
      }

      await trx.deleteFrom("session").where("userId", "=", userId).execute();

      await writeAuditLog(trx, actor, {
        action: "staff.password.reset",
        classId: null,
        details: { teacherId: teacher.id, teacherName: teacher.name },
      });
      return true;
    });
}

/** 서버에서 비밀번호를 다시 정할 계정을 아이디로 찾습니다. 없으면 null */
export async function findStaffByUsername(
  username: string,
): Promise<{ userId: string; name: string; role: StaffRole } | null> {
  const user = await db()
    .selectFrom("user")
    .select(["id", "name", "role"])
    // Better Auth username 플러그인은 아이디를 소문자로 저장합니다.
    .where("username", "=", username.toLowerCase())
    .executeTakeFirst();
  return user ? { userId: user.id, name: user.name, role: toRole(user.role) } : null;
}

/**
 * 서버 관리 스크립트(`pnpm staff:reset-password`)용: 관리자(원장)·강사 계정의 비밀번호를 다시 정합니다.
 * 화면에서는 원장 계정의 비밀번호를 바꾸지 않으므로(2026-12-06 결정) 분실 복구는 이 스크립트로만 합니다.
 * 한 트랜잭션에서 비밀번호 해시를 바꾸고, 그 계정의 로그인 세션을 모두 지우고, 감사 로그를 남깁니다.
 * 바꾼 사람은 로그인한 계정이 아니라 "서버 관리"로 남깁니다(계정 id 없음). 비밀번호는 기록하지 않습니다.
 * 결과: 바꿨으면 true, 없는 계정이면 false
 */
export async function resetStaffPasswordFromServer(
  userId: string,
  password: string,
): Promise<boolean> {
  const passwordHash = await hashPassword(password);

  return db()
    .transaction()
    .execute(async (trx) => {
      const user = await trx
        .selectFrom("user")
        .select(["id", "name", "username"])
        .where("id", "=", userId)
        .forUpdate()
        .executeTakeFirst();
      if (!user) return false;

      const updated = await trx
        .updateTable("account")
        .set({ password: passwordHash, updatedAt: new Date() })
        .where("userId", "=", userId)
        .where("providerId", "=", "credential")
        .returning("id")
        .executeTakeFirst();
      if (!updated) {
        await trx
          .insertInto("account")
          .values({
            accountId: userId,
            providerId: "credential",
            userId,
            password: passwordHash,
          })
          .execute();
      }

      await trx.deleteFrom("session").where("userId", "=", userId).execute();

      await writeAuditLog(trx, { userId: null, name: "서버 관리" }, {
        action: "staff.password.reset",
        classId: null,
        details: {
          teacherId: user.id,
          teacherName: user.name,
          ...(user.username ? { username: user.username } : {}),
        },
      });
      return true;
    });
}
