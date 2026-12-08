import "server-only";
import { z } from "zod";
import { db } from "./db";
import { hashPassword, verifyPassword } from "./password";
import { findNextWindow, findSubmitWindow, type SubmitWindow } from "./schedule";
import { newSessionToken } from "./student-session";

/**
 * 학생 입장: 반 QR(joinToken) → 이름 + PIN → 학생 세션과 입실 기록.
 * 확인 순서: 반(있음·보관 안 됨) → 지금 수업 시간 → 이 반에 지금 등록된 같은 이름 → PIN 잠금 → PIN.
 * 이름이 없을 때와 PIN이 틀릴 때는 같은 결과(invalid)라 등록된 이름을 알아낼 수 없습니다.
 */

/** PIN을 연속으로 틀릴 수 있는 횟수와 잠그는 시간(2026-12-06 결정) */
export const PIN_MAX_FAILURES = 5;
export const PIN_LOCK_MINUTES = 10;

/** 반 QR 토큰 모양. v2(base64url 43자)와 v1("class-" + 16진수)을 모두 받습니다. */
export const joinTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{16,100}$/);

export type JoinInfo = {
  className: string;
  archived: boolean;
  /** 지금 열린 수업. 없으면 null */
  window: SubmitWindow | null;
  /** 지금 열려 있지 않을 때 다음 수업 */
  next: SubmitWindow | null;
};

async function findClassByToken(joinToken: string) {
  if (!joinTokenSchema.safeParse(joinToken).success) return undefined;
  return db()
    .selectFrom("classes")
    .select(["id", "name", "archivedAt", "preEntryMinutes", "gracePeriodMinutes"])
    .where("joinToken", "=", joinToken)
    .executeTakeFirst();
}

async function classSlots(classId: string) {
  return db()
    .selectFrom("class_schedules")
    .select(["weekday", "startMinute", "endMinute"])
    .where("classId", "=", classId)
    .execute();
}

/** 입장 화면에 보여 줄 반과 수업 시간. 토큰이 맞지 않으면 null(404) */
export async function getJoinInfo(joinToken: string, now: Date): Promise<JoinInfo | null> {
  const cls = await findClassByToken(joinToken);
  if (!cls) return null;
  const slots = await classSlots(cls.id);
  const window = findSubmitWindow(slots, cls, now);
  return {
    className: cls.name,
    archived: cls.archivedAt !== null,
    window,
    next: window ? null : findNextWindow(slots, cls, now),
  };
}

export type EnterResult =
  | { status: "entered"; token: string; expiresAt: Date; studentId: string; classId: string }
  | { status: "missing" }
  | { status: "closed" }
  | { status: "invalid" }
  | { status: "locked"; until: Date; studentId: string };

// 이름이 없을 때도 PIN 확인만큼 시간을 써서, 응답 시간으로 등록된 이름을 알아낼 수 없게 합니다.
let dummyHash: Promise<string> | undefined;
async function spendVerifyTime(pin: string) {
  dummyHash ??= hashPassword("dummy-pin-for-timing");
  await verifyPassword({ hash: await dummyHash, password: pin });
}

/**
 * 입장을 시도합니다. 이름은 normalizeStudentName으로 정리된 값, PIN은 숫자 4자리여야 합니다.
 * 성공하면 세션 행과 입실 기록(그 수업에 처음이면)을 한 트랜잭션으로 만들고 쿠키에 넣을 토큰을 돌려줍니다.
 */
export async function enterClass(
  joinToken: string,
  name: string,
  pin: string,
  now: Date,
): Promise<EnterResult> {
  const cls = await findClassByToken(joinToken);
  if (!cls) return { status: "missing" };
  // 보관된 반은 입장할 수 없습니다(permissions.md).
  if (cls.archivedAt !== null) return { status: "closed" };
  const window = findSubmitWindow(await classSlots(cls.id), cls, now);
  if (!window) return { status: "closed" };

  // 이 반에 지금 등록된 학생만 찾습니다(v1은 등록 여부를 보지 않았음). 같은 반 동명이인은 없습니다.
  const student = await db()
    .selectFrom("class_students")
    .innerJoin("students", "students.id", "class_students.studentId")
    .select("students.id")
    .where("class_students.classId", "=", cls.id)
    .where("class_students.removedAt", "is", null)
    .where("students.name", "=", name)
    .executeTakeFirst();
  if (!student) {
    await spendVerifyTime(pin);
    return { status: "invalid" };
  }

  return db()
    .transaction()
    .execute(async (trx): Promise<EnterResult> => {
      // 같은 학생의 동시 시도가 실패 횟수를 건너뛰지 않게 학생 행을 잠급니다.
      const row = await trx
        .selectFrom("students")
        .select(["pinHash", "pinFailedCount", "pinLockedUntil"])
        .where("id", "=", student.id)
        .forUpdate()
        .executeTakeFirstOrThrow();
      if (row.pinLockedUntil && row.pinLockedUntil > now) {
        return { status: "locked", until: row.pinLockedUntil, studentId: student.id };
      }

      if (!(await verifyPassword({ hash: row.pinHash, password: pin }))) {
        const failures = row.pinFailedCount + 1;
        if (failures >= PIN_MAX_FAILURES) {
          const until = new Date(now.getTime() + PIN_LOCK_MINUTES * 60_000);
          await trx
            .updateTable("students")
            .set({ pinFailedCount: 0, pinLockedUntil: until })
            .where("id", "=", student.id)
            .execute();
          return { status: "locked", until, studentId: student.id };
        }
        await trx
          .updateTable("students")
          .set({ pinFailedCount: failures, pinLockedUntil: null })
          .where("id", "=", student.id)
          .execute();
        return { status: "invalid" };
      }

      if (row.pinFailedCount !== 0 || row.pinLockedUntil !== null) {
        await trx
          .updateTable("students")
          .set({ pinFailedCount: 0, pinLockedUntil: null })
          .where("id", "=", student.id)
          .execute();
      }

      // 여러 기기 동시 사용을 허용합니다(이전 세션은 그대로, 2026-12-06 결정).
      const { token, tokenHash } = newSessionToken();
      await trx
        .insertInto("student_sessions")
        .values({
          tokenHash,
          studentId: student.id,
          classId: cls.id,
          classStart: window.classStart,
          expiresAt: window.closesAt,
        })
        .execute();
      // 입실은 그 수업에 처음 입장한 시각 한 번만 남깁니다(다시 들어와도 바뀌지 않음).
      // 퇴실한 뒤 같은 수업에 다시 들어오면 퇴실 기록을 지워 다시 수업 중으로 둡니다(2026-12-08 사용자 결정).
      // closesAt은 입장할 때의 제출 마감이고 자동 퇴실 시각이 됩니다.
      await trx
        .insertInto("attendances")
        .values({
          classId: cls.id,
          studentId: student.id,
          classStart: window.classStart,
          classEnd: window.classEnd,
          closesAt: window.closesAt,
          entryAt: now,
        })
        .onConflict((oc) =>
          oc
            .columns(["classId", "studentId", "classStart"])
            .doUpdateSet({ exitAt: null, exitSource: null }),
        )
        .execute();

      return {
        status: "entered",
        token,
        expiresAt: window.closesAt,
        studentId: student.id,
        classId: cls.id,
      };
    });
}

/** 학생 화면에 보여 줄 이번 수업의 입실 시각(퇴실 후 다시 들어와도 처음 입실 시각) */
export async function getEntryTime(
  classId: string,
  studentId: string,
  classStart: Date,
): Promise<Date | null> {
  const row = await db()
    .selectFrom("attendances")
    .select("entryAt")
    .where("classId", "=", classId)
    .where("studentId", "=", studentId)
    .where("classStart", "=", classStart)
    .executeTakeFirst();
  return row?.entryAt ?? null;
}
