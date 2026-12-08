import "server-only";
import { sql } from "kysely";
import { listAllAttendanceForBackup } from "./attendance";
import {
  attendanceBackupFileNames,
  attendanceCleanupTargetMonth,
  isCleanableMonth,
  monthKey,
  type YearMonth,
} from "./attendance-cleanup-rules";
import { writeAuditLog } from "./audit-log";
import { readBackupFile, writeBackupFile } from "./backup-store";
import { db } from "./db";
import { buildAttendanceWorkbook, countAttendanceRows } from "./excel/attendance-workbook";
import { logger } from "./logger";
import { kstMonthRange } from "./time";

/**
 * 월간 출석 정리 배치(2026-12-08, data-safety.md). 1년이 지난 달의 출석을 지웁니다(제출 정리와 달리 남기는 것이 없음).
 *
 * 순서
 * 1. 이미 정리한 달(감사 로그가 있음)이면 건너뜀
 * 2. 그 달 전체 반 출석으로 백업 Excel을 만들어 BACKUP_DIR에 저장(덮어쓰지 않음)
 * 3. 저장한 파일을 다시 읽어 "출석 기록" 행 수가 DB 건수와 같은지 확인. 다르면 아무것도 지우지 않고 오류
 * 4. 한 트랜잭션: 건수를 다시 확인하고 지운 뒤 감사 로그
 * 다른 테이블이 출석을 참조하지 않아 DB 행만 지우면 됩니다(사진 같은 파일 없음).
 */

export type AttendanceCleanupResult =
  | { status: "already_done"; year: number; month: number; backupFile: string | null }
  | { status: "nothing"; year: number; month: number }
  | { status: "dry_run"; year: number; month: number; attendances: number }
  | { status: "done"; year: number; month: number; attendances: number; backupFile: string };

/** 두 실행(예약 작업과 수동 스크립트)이 동시에 지우지 않게 하는 트랜잭션 잠금 키 */
const LOCK_KEY = "attendance-monthly-cleanup";

async function findDone(target: YearMonth, executor = db()): Promise<{ backupFile: string | null } | null> {
  const row = await executor
    .selectFrom("audit_logs")
    .select(sql<string | null>`"details"->>'backupFile'`.as("backupFile"))
    .where("action", "=", "attendance.cleanup")
    .where(sql<boolean>`"details"->>'year' = ${String(target.year)} AND "details"->>'month' = ${String(target.month)}`)
    .executeTakeFirst();
  return row ? { backupFile: row.backupFile } : null;
}

/** 정리할 수 있는데 아직 안 한 달 목록(출석이 있는 달만, 오래된 순). 서버가 꺼져 있어 놓친 달도 따라잡습니다. */
export async function listPendingAttendanceMonths(now: Date): Promise<YearMonth[]> {
  const target = attendanceCleanupTargetMonth(now);
  const { end } = kstMonthRange(target.year, target.month);
  const rows = await db()
    .selectFrom("attendances")
    .select([
      sql<number>`EXTRACT(YEAR FROM "classStart" AT TIME ZONE 'Asia/Seoul')::int`.as("year"),
      sql<number>`EXTRACT(MONTH FROM "classStart" AT TIME ZONE 'Asia/Seoul')::int`.as("month"),
    ])
    .where("classStart", "<", end)
    .groupBy(["year", "month"])
    .orderBy("year")
    .orderBy("month")
    .execute();
  const pending: YearMonth[] = [];
  for (const r of rows) if (!(await findDone(r))) pending.push({ year: r.year, month: r.month });
  return pending;
}

/**
 * target 달의 출석을 정리합니다. dryRun이면 건수만 돌려주고 아무것도 쓰거나 지우지 않습니다.
 * 1년이 안 지난 달이면 오류입니다.
 */
export async function runAttendanceCleanup(
  target: YearMonth,
  options: { now: Date; dryRun?: boolean },
): Promise<AttendanceCleanupResult> {
  const { now } = options;
  const key = monthKey(target);
  if (!isCleanableMonth(target, now)) {
    throw new Error(`${key}는 아직 정리할 수 없습니다. 1년이 지난 달까지만 정리합니다.`);
  }
  const done = await findDone(target);
  if (done) return { status: "already_done", ...target, backupFile: done.backupFile };

  const range = kstMonthRange(target.year, target.month);
  const rows = await listAllAttendanceForBackup(range);
  if (rows.length === 0) return { status: "nothing", ...target };
  if (options.dryRun) return { status: "dry_run", ...target, attendances: rows.length };

  // 2~3. 백업과 확인
  const buffer = await buildAttendanceWorkbook({
    periodLabel: `${target.year}년 ${target.month}월`,
    scopeLabel: "전체",
    generatedAt: now,
    rows,
  });
  const names = attendanceBackupFileNames(target, now);
  const backupFile = await writeBackupFile(names.name, names.fallbackName, buffer);
  const savedRows = await countAttendanceRows(await readBackupFile(backupFile));
  if (savedRows !== rows.length) {
    throw new Error(`백업 확인 실패: 파일 ${savedRows}행, DB ${rows.length}건. 아무것도 지우지 않았습니다.`);
  }
  logger.info({ month: key, backupFile, rowCount: rows.length }, "출석 정리 백업을 저장하고 확인했습니다.");

  // 4. 한 트랜잭션으로 지우고 기록
  const outcome = await db()
    .transaction()
    .execute(async (trx) => {
      await sql`SELECT pg_advisory_xact_lock(hashtext(${LOCK_KEY}))`.execute(trx);
      if (await findDone(target, trx)) return null;

      const { count } = await trx
        .selectFrom("attendances")
        .select((eb) => eb.fn.countAll<string>().as("count"))
        .where("classStart", ">=", range.start)
        .where("classStart", "<", range.end)
        .executeTakeFirstOrThrow();
      if (Number(count) !== rows.length) {
        throw new Error(`백업 뒤 출석 건수가 바뀌었습니다(${rows.length} → ${count}). 아무것도 지우지 않았습니다.`);
      }

      await trx
        .deleteFrom("attendances")
        .where("classStart", ">=", range.start)
        .where("classStart", "<", range.end)
        .execute();
      await writeAuditLog(trx, null, {
        action: "attendance.cleanup",
        classId: null,
        details: { year: target.year, month: target.month, attendances: rows.length, backupFile },
      });
      return rows.length;
    });
  if (outcome === null) {
    // 다른 실행이 먼저 끝냈습니다. 방금 만든 백업은 남겨 둡니다(지우지 않음).
    return { status: "already_done", ...target, backupFile: (await findDone(target))?.backupFile ?? null };
  }
  logger.info({ month: key, backupFile, attendances: outcome }, "출석 정리를 마쳤습니다.");
  return { status: "done", ...target, attendances: outcome, backupFile };
}

/** 예약 작업이 부릅니다: 놓친 달까지 오래된 순으로 모두 정리합니다. 한 달이라도 실패하면 오류를 던져 다시 시도하게 합니다. */
export async function runPendingAttendanceCleanups(now: Date): Promise<AttendanceCleanupResult[]> {
  const results: AttendanceCleanupResult[] = [];
  for (const month of await listPendingAttendanceMonths(now)) {
    results.push(await runAttendanceCleanup(month, { now }));
  }
  return results;
}
