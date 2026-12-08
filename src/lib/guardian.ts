import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { StaffSession } from "./authz";
import { db } from "./db";
import { writeAuditLog } from "./audit-log";
import { GUARDIAN_TOKEN_PATTERN, guardianRange, todayStatus, withExit, type TodayStatus } from "./guardian-rules";
import { env } from "./env";
import { kstDayRange } from "./time";
import type { EffectiveExit } from "./attendance-rules";

/**
 * 보호자 링크(2026-12-08). 보호자는 로그인 없이 링크로 자녀의 입퇴실 기록만 봅니다.
 * 토큰은 무작위 256비트이고 DB에는 SHA-256 해시만 둡니다. 학생마다 링크 하나, 다시 발급하면 예전 링크가 끊깁니다.
 */

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function guardianUrl(token: string): string {
  return new URL(`/guardian/${token}`, env().BETTER_AUTH_URL).toString();
}

/**
 * 이 직원이 이 학생의 링크를 다룰 수 있는지. 관리자는 모든 학생, 강사는 담당 반에 지금 등록된 학생만
 * (PIN 재설정과 같은 규칙, 사용자 결정). 보관된 반은 읽기 전용이라 강사 권한의 근거가 되지 않습니다.
 */
async function canManage(session: StaffSession, studentId: string): Promise<boolean> {
  if (session.role === "admin") {
    const row = await db().selectFrom("students").select("id").where("id", "=", studentId).executeTakeFirst();
    return !!row;
  }
  const row = await db()
    .selectFrom("class_students as cs")
    .innerJoin("class_teachers as ct", "ct.classId", "cs.classId")
    .innerJoin("classes", "classes.id", "cs.classId")
    .select("cs.studentId")
    .where("cs.studentId", "=", studentId)
    .where("cs.removedAt", "is", null)
    .where("classes.archivedAt", "is", null)
    .where("ct.userId", "=", session.userId)
    .executeTakeFirst();
  return !!row;
}

export type LinkStatus = {
  /** 발급됐고 폐기되지 않음 */
  active: boolean;
  createdAt: Date;
  revokedAt: Date | null;
  lastAccessedAt: Date | null;
};

/** 학생의 링크 상태(토큰은 돌려주지 않음). 발급한 적이 없으면 null. 권한 확인은 부르는 쪽에서 합니다. */
export async function getLinkStatus(studentId: string): Promise<LinkStatus | null> {
  const row = await db()
    .selectFrom("guardian_links")
    .select(["createdAt", "revokedAt", "lastAccessedAt"])
    .where("studentId", "=", studentId)
    .executeTakeFirst();
  return row ? { ...row, active: row.revokedAt === null } : null;
}

/** 강사 화면에서 이 학생의 링크를 다룰 수 있는지(카드를 보여 줄지). */
export async function canManageGuardianLink(session: StaffSession, studentId: string): Promise<boolean> {
  return canManage(session, studentId);
}

/**
 * 링크를 발급하거나 다시 발급합니다. 새 주소를 돌려주며 이 한 번만 볼 수 있습니다.
 * 권한 확인과 발급, 감사 로그가 한 트랜잭션입니다.
 */
export async function issueGuardianLink(
  session: StaffSession,
  studentId: string,
): Promise<{ url: string } | "forbidden"> {
  if (!(await canManage(session, studentId))) return "forbidden";
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);

  await db()
    .transaction()
    .execute(async (trx) => {
      await trx
        .insertInto("guardian_links")
        .values({ studentId, tokenHash, createdBy: session.userId })
        .onConflict((oc) =>
          oc.column("studentId").doUpdateSet({
            tokenHash,
            createdBy: session.userId,
            createdAt: new Date(),
            revokedAt: null,
            lastAccessedAt: null,
          }),
        )
        .execute();
      await writeAuditLog(trx, session, { action: "guardian.link.issue", classId: null, details: { studentId } });
    });
  return { url: guardianUrl(token) };
}

/** 링크를 폐기합니다. 이미 폐기됐거나 없으면 바꾸지 않습니다. */
export async function revokeGuardianLink(
  session: StaffSession,
  studentId: string,
): Promise<"revoked" | "none" | "forbidden"> {
  if (!(await canManage(session, studentId))) return "forbidden";
  return db()
    .transaction()
    .execute(async (trx) => {
      const result = await trx
        .updateTable("guardian_links")
        .set({ revokedAt: new Date() })
        .where("studentId", "=", studentId)
        .where("revokedAt", "is", null)
        .executeTakeFirst();
      if (Number(result.numUpdatedRows) === 0) return "none";
      await writeAuditLog(trx, session, { action: "guardian.link.revoke", classId: null, details: { studentId } });
      return "revoked";
    });
}

export type GuardianRecordRow = {
  id: string;
  className: string;
  classStart: Date;
  classEnd: Date;
  entryAt: Date;
  exit: EffectiveExit;
};

export type GuardianView = {
  studentName: string;
  status: TodayStatus;
  /** 오늘 입실한 기록 중 가장 늦은 것(없으면 null) */
  latestToday: GuardianRecordRow | null;
  /** 최근 30일, 입실 늦은 순 */
  records: GuardianRecordRow[];
};

/**
 * 보호자 화면 데이터. 토큰이 없거나 형식이 틀리거나 폐기됐으면 null(같은 안내 화면, 이유는 구분하지 않음).
 * 보이는 것은 학생이 지금 등록된 반의 입퇴실뿐입니다(사용자 결정). 제출·사진·과제는 읽지 않습니다.
 * 조회할 때마다 마지막 조회 시각을 남깁니다.
 */
export async function getGuardianView(token: string, now: Date): Promise<GuardianView | null> {
  if (!GUARDIAN_TOKEN_PATTERN.test(token)) return null;

  const link = await db()
    .updateTable("guardian_links")
    .set({ lastAccessedAt: now })
    .where("tokenHash", "=", hashToken(token))
    .where("revokedAt", "is", null)
    .returning("studentId")
    .executeTakeFirst();
  if (!link) return null;

  const student = await db().selectFrom("students").select("name").where("id", "=", link.studentId).executeTakeFirst();
  if (!student) return null;

  const range = guardianRange(now);
  const rows = await db()
    .selectFrom("attendances as a")
    .innerJoin("classes", "classes.id", "a.classId")
    .innerJoin("class_students as cs", (join) =>
      join.onRef("cs.classId", "=", "a.classId").onRef("cs.studentId", "=", "a.studentId"),
    )
    .select([
      "a.id",
      "classes.name as className",
      "a.classStart",
      "a.classEnd",
      "a.closesAt",
      "a.entryAt",
      "a.exitAt",
      "a.exitSource",
    ])
    .where("a.studentId", "=", link.studentId)
    .where("cs.removedAt", "is", null)
    .where("a.entryAt", ">=", range.start)
    .where("a.entryAt", "<", range.end)
    .orderBy("a.entryAt", "desc")
    .execute();

  const records = rows.map((r) => {
    const v = withExit(r, now);
    return {
      id: r.id,
      className: r.className,
      classStart: r.classStart,
      classEnd: r.classEnd,
      entryAt: r.entryAt,
      exit: v.exit,
    };
  });
  const status = todayStatus(records, now);
  const latestToday = status === "none" ? null : (records.find((r) => isToday(r.entryAt, now)) ?? null);
  return { studentName: student.name, status, latestToday, records };
}

function isToday(entryAt: Date, now: Date): boolean {
  const { start, end } = kstDayRange(now);
  return entryAt >= start && entryAt < end;
}
