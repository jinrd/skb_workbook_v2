import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { sql } from "kysely";
import { cookies } from "next/headers";
import { cache } from "react";
import { db } from "./db";
import { env } from "./env";

/**
 * 학생 세션(직접 구현, tech-stack.md). 쿠키에는 무작위 토큰만 두고 DB에는 SHA-256 해시만 저장합니다.
 * 세션은 한 수업에 묶이고 그 수업의 제출 마감(수업 끝 + 제출 유예)에 끝납니다.
 * 강사 세션(Better Auth)과 쿠키·테이블이 따로라 서로 섞이지 않습니다.
 */

export const STUDENT_COOKIE = "skb_student";

export type StudentSession = {
  sessionId: string;
  studentId: string;
  studentName: string;
  classId: string;
  className: string;
  classStart: Date;
  expiresAt: Date;
};

/** 새 세션 토큰(256비트)과 저장할 해시 */
export function newSessionToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashSessionToken(token) };
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * 현재 요청의 학생 세션. 없거나, 끝났거나, 무효화됐으면 null입니다.
 * 세션이 살아 있어도 그 반에서 빠졌거나 반이 보관되면 바로 null입니다(매 요청 DB 확인).
 */
export const getStudentSession = cache(async (): Promise<StudentSession | null> => {
  const token = (await cookies()).get(STUDENT_COOKIE)?.value;
  if (!token || token.length > 100) return null;

  const row = await db()
    .selectFrom("student_sessions as s")
    .innerJoin("students", "students.id", "s.studentId")
    .innerJoin("classes", "classes.id", "s.classId")
    .innerJoin("class_students as cs", (join) =>
      join.onRef("cs.classId", "=", "s.classId").onRef("cs.studentId", "=", "s.studentId"),
    )
    .select([
      "s.id as sessionId",
      "s.studentId",
      "students.name as studentName",
      "s.classId",
      "classes.name as className",
      "s.classStart",
      "s.expiresAt",
    ])
    .where("s.tokenHash", "=", hashSessionToken(token))
    .where("s.revokedAt", "is", null)
    // 만료는 DB 시각으로 비교합니다(렌더링 중 new Date()를 쓰지 않음, cacheComponents).
    .where("s.expiresAt", ">", sql<Date>`now()`)
    .where("cs.removedAt", "is", null)
    .where("classes.archivedAt", "is", null)
    .executeTakeFirst();
  return row ?? null;
});

/** 입장에 성공한 뒤 쿠키를 씁니다. Server Action 안에서만 부릅니다. */
export async function setStudentCookie(token: string, expiresAt: Date): Promise<void> {
  (await cookies()).set(STUDENT_COOKIE, token, {
    httpOnly: true,
    // 운영 주소가 https면 secure. 학원 PC에서 http로 띄우는 개발 환경도 동작하게 합니다.
    secure: env().BETTER_AUTH_URL.startsWith("https://"),
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

/** 이 기기의 세션을 끝냅니다(DB에서 무효화 + 쿠키 삭제). Server Action 안에서만 부릅니다. */
export async function endStudentSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(STUDENT_COOKIE)?.value;
  if (token && token.length <= 100) {
    await db()
      .updateTable("student_sessions")
      .set({ revokedAt: new Date() })
      .where("tokenHash", "=", hashSessionToken(token))
      .where("revokedAt", "is", null)
      .execute();
  }
  store.delete(STUDENT_COOKIE);
}
