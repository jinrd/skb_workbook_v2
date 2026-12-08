import "server-only";
import { sql, type Kysely } from "kysely";
import type { AuditFilter } from "./audit-filter";
import { db } from "./db";
import type { DB, JsonValue } from "./db-types";
import { kstMonthRange } from "./time";

/**
 * 기록에 남길 "바꾼 사람". 강사·관리자 세션(StaffSession)을 그대로 넘겨도 됩니다.
 * userId가 null이면 로그인한 계정이 아닌 사람의 작업입니다(서버 관리 스크립트: name "서버 관리").
 */
export type AuditActor = { userId: string | null; name: string };

/** 한 칸의 바뀌기 전·후 값 */
export type FieldChange = { from: unknown; to: unknown };

/**
 * 감사 로그 종류와 각 종류의 details 모양. 종류를 늘릴 때는 여기에 더합니다(DB CHECK는 없음).
 * 학생 개인정보는 details에 넣지 않습니다.
 */
export type AuditEntry =
  | {
      action: "class.create";
      classId: string;
      details: { values: Record<string, unknown> };
    }
  | {
      action: "class.update";
      classId: string;
      details: { changes: Record<string, FieldChange> };
    }
  | {
      // class.join.regenerate: 반 QR(입장 토큰)을 새로 만듦. 토큰 값은 남기지 않습니다.
      action: "class.archive" | "class.unarchive" | "class.join.regenerate";
      classId: string;
      details: Record<string, never>;
    }
  | {
      action: "class.teacher.assign" | "class.teacher.remove";
      classId: string;
      details: { teacherId: string; teacherName: string };
    }
  | {
      // 시간표 추가는 고른 요일 수만큼, 삭제는 한 줄. 시각은 KST 하루 중 분입니다.
      action: "class.schedule.add" | "class.schedule.remove";
      classId: string;
      details: {
        slots: { weekday: number; startMinute: number; endMinute: number }[];
      };
    }
  | {
      // 학생 명단. 학생 이름은 넣지 않고 id만 남깁니다(학생 개인정보, data-safety.md).
      // 변경 기록 화면은 id로 지금 이름을 찾아 보여 줍니다.
      action: "class.student.add";
      classId: string;
      details: { studentId: string; newStudent: boolean };
    }
  | {
      action: "class.student.remove" | "class.student.pin.reset";
      classId: string;
      details: { studentId: string };
    }
  | {
      // 연습 과제. 과제 이름은 개인정보가 아니라 기록 당시 이름을 남깁니다. 순서 바꾸기는 남기지 않습니다.
      action: "class.task.add" | "class.task.hide" | "class.task.unhide";
      classId: string;
      details: { taskId: string; name: string };
    }
  | {
      action: "class.task.rename";
      classId: string;
      details: { taskId: string; from: string; to: string };
    }
  | {
      // 강사 계정 기록은 반과 무관해서 classId가 없습니다. 화면의 "반" 열에는 "강사 계정"으로 보입니다.
      action:
        | "staff.create"
        | "staff.suspend"
        | "staff.unsuspend"
        | "staff.password.reset";
      classId: null;
      // 비밀번호와 해시는 넣지 않습니다.
      details: { teacherId: string; teacherName: string; username?: string };
    }
  | {
      // 보호자 링크 발급(다시 발급 포함)·폐기(2026-12-08). 학생 단위라 classId가 없습니다.
      // 학생 이름은 넣지 않고 id만 남깁니다. 토큰은 남기지 않습니다.
      action: "guardian.link.issue" | "guardian.link.revoke";
      classId: null;
      details: { studentId: string };
    }
  | {
      // 월간 출석 정리 배치(2026-12-08). 모든 반이 대상이라 classId가 없고 자동 작업이라 actor도 없습니다.
      action: "attendance.cleanup";
      classId: null;
      details: { year: number; month: number; attendances: number; backupFile: string };
    }
  | {
      // 업데이트 게시판 글 쓰기·고치기(2026-12-08). 반과 무관합니다. 제목은 공개 공지라 남깁니다.
      action: "update.create" | "update.edit";
      classId: null;
      details: { updateId: string; title: string };
    }
  | {
      // 연간 정리 배치(2026-12-08). 모든 반이 대상이라 classId가 없고, 자동 작업이라 actor도 없습니다.
      // 건수와 백업 파일 이름만 남깁니다(학생 개인정보 없음).
      action: "submission.cleanup";
      classId: null;
      details: { year: number; submissions: number; memos: number; photos: number; backupFile: string };
    };

export type AuditAction = AuditEntry["action"];

/**
 * 감사 로그 한 줄을 씁니다. 바꾸는 작업과 같은 트랜잭션(trx)을 넘겨서,
 * 작업은 됐는데 기록이 없거나 기록만 남는 일이 없게 합니다.
 */
export async function writeAuditLog(
  executor: Kysely<DB>,
  actor: AuditActor | null,
  entry: AuditEntry,
): Promise<void> {
  await executor
    .insertInto("audit_logs")
    .values({
      actorId: actor?.userId ?? null,
      actorName: actor?.name ?? null,
      action: entry.action,
      classId: entry.classId,
      // 객체를 문자열로 바꿔 넘깁니다. pg는 배열을 Postgres 배열로 바꾸므로 jsonb에는 문자열이 안전합니다.
      details: JSON.stringify(entry.details),
    })
    .execute();
}

/**
 * 같은 키를 가진 두 값에서 바뀐 칸만 { from, to }로 돌려줍니다.
 * null과 undefined는 같은 "값 없음"으로 봅니다. 바뀐 칸이 없으면 빈 객체입니다.
 */
export function diffChanges<T extends Record<string, unknown>>(
  before: T,
  after: T,
  keys: readonly (keyof T & string)[],
): Record<string, FieldChange> {
  const changes: Record<string, FieldChange> = {};
  for (const key of keys) {
    const from = before[key] ?? null;
    const to = after[key] ?? null;
    if (!Object.is(from, to)) changes[key] = { from, to };
  }
  return changes;
}

/** 변경 기록 화면 한 줄. details는 jsonb라 모양을 믿지 않고 화면에서 확인합니다. */
export type AuditLogRow = {
  id: string;
  action: string;
  actorName: string | null;
  classId: string | null;
  /** 반이 지워졌으면 null */
  className: string | null;
  /** 학생 기록이면 지금 학생 이름(details에는 id만 있음). 아니면 null */
  studentName: string | null;
  details: JsonValue;
  createdAt: Date;
};

/** 한 화면에 보여 줄 최대 기록 수. 넘으면 화면에서 잘렸다고 알립니다. */
export const AUDIT_LOG_LIMIT = 500;

/**
 * 한 달(KST)의 변경 기록을 최근 순으로 돌려줍니다. classId가 있으면 그 반만입니다.
 * 잘렸는지 알 수 있게 AUDIT_LOG_LIMIT + 1개까지 읽습니다.
 * 권한은 확인하지 않습니다. 관리자 화면에서 requireAdmin 뒤에만 부르세요.
 */
export async function listAuditLogs(filter: AuditFilter): Promise<AuditLogRow[]> {
  const { start, end } = kstMonthRange(filter.year, filter.month);
  return db()
    .selectFrom("audit_logs")
    .leftJoin("classes", "classes.id", "audit_logs.classId")
    // 학생 기록은 이름 대신 id만 남기므로 지금 이름을 찾아 붙입니다(관리자 화면에서만 보임).
    .leftJoin("students", (join) =>
      join.on(sql<boolean>`"students"."id" = "audit_logs"."details"->>'studentId'`),
    )
    .select([
      "audit_logs.id",
      "audit_logs.action",
      "audit_logs.actorName",
      "audit_logs.classId",
      "classes.name as className",
      "students.name as studentName",
      "audit_logs.details",
      "audit_logs.createdAt",
    ])
    .where("audit_logs.createdAt", ">=", start)
    .where("audit_logs.createdAt", "<", end)
    .$if(filter.classId !== null, (qb) =>
      qb.where("audit_logs.classId", "=", filter.classId),
    )
    .orderBy("audit_logs.createdAt", "desc")
    .orderBy("audit_logs.id", "desc")
    .limit(AUDIT_LOG_LIMIT + 1)
    .execute();
}
