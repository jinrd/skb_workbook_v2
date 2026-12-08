import "server-only";
import { sql } from "kysely";
import { removeFiles } from "./attachment-store";
import { writeAuditLog } from "./audit-log";
import { readBackupFile, writeBackupFile } from "./backup-store";
import { db } from "./db";
import { buildSubmissionWorkbook, countSubmissionRows } from "./excel/submission-workbook";
import { logger } from "./logger";
import { listExportRows } from "./submission-export";
import { kstYearRange } from "./time";
import { backupFileNames, isCleanableYear } from "./yearly-cleanup-rules";

/**
 * 연간 정리 배치(2026-12-08, data-safety.md). 한 해의 제출에서 메모와 사진을 지우고 회차별 시간은 남깁니다.
 *
 * 순서
 * 1. 이미 정리한 해(감사 로그가 있음)면 건너뜀
 * 2. 그해 전체 반 제출로 백업 Excel을 만들어 BACKUP_DIR에 저장(덮어쓰지 않음)
 * 3. 저장한 파일을 다시 읽어 "제출 기록" 행 수가 DB 건수와 같은지 확인. 다르면 아무것도 지우지 않고 오류
 * 4. 한 트랜잭션: 메모 비우기, 사진 행 지우기, 감사 로그
 * 5. 커밋한 뒤 NAS 파일 지우기. 실패한 파일은 경로(무작위 id)만 로그에 남김
 *    DB를 먼저 지워서, 실패해도 "DB에는 있는데 파일이 없는 사진"이 아니라 아무도 가리키지 않는 비공개 파일만 남습니다.
 */

export type CleanupCounts = { submissions: number; memos: number; photos: number };

export type CleanupResult =
  | ({ status: "already_done"; year: number } & { backupFile: string | null })
  | ({ status: "dry_run"; year: number } & CleanupCounts)
  | ({ status: "done"; year: number; backupFile: string; fileErrors: number } & CleanupCounts);

/** 두 실행(예약 작업과 수동 스크립트)이 동시에 지우지 않게 하는 트랜잭션 잠금 키 */
const LOCK_KEY = "submission-yearly-cleanup";

async function findDone(year: number, executor = db()): Promise<{ backupFile: string | null } | null> {
  const row = await executor
    .selectFrom("audit_logs")
    .select(sql<string | null>`"details"->>'backupFile'`.as("backupFile"))
    .where("action", "=", "submission.cleanup")
    .where(sql<boolean>`"details"->>'year' = ${String(year)}`)
    .executeTakeFirst();
  return row ? { backupFile: row.backupFile } : null;
}

async function countTargets(range: { start: Date; end: Date }): Promise<CleanupCounts> {
  const row = await db()
    .selectFrom("submissions")
    .select((eb) => [
      eb.fn.countAll<string>().as("submissions"),
      eb.fn.count<string>("memo").as("memos"),
      eb
        .selectFrom("submission_photos")
        .innerJoin("submissions as s", "s.id", "submission_photos.submissionId")
        .select((e) => e.fn.countAll<string>().as("c"))
        .where("s.submittedAt", ">=", range.start)
        .where("s.submittedAt", "<", range.end)
        .as("photos"),
    ])
    .where("submittedAt", ">=", range.start)
    .where("submittedAt", "<", range.end)
    .executeTakeFirstOrThrow();
  return { submissions: Number(row.submissions), memos: Number(row.memos), photos: Number(row.photos ?? 0) };
}

/**
 * year의 제출을 정리합니다. dryRun이면 건수만 돌려주고 아무것도 쓰거나 지우지 않습니다.
 * 2년 전 해보다 최근이면 오류입니다(아직 보관 기간 안).
 */
export async function runYearlyCleanup(
  year: number,
  options: { now: Date; dryRun?: boolean },
): Promise<CleanupResult> {
  const { now } = options;
  if (!isCleanableYear(year, now)) {
    throw new Error(`${year}년은 아직 정리할 수 없습니다. 2년 전 해까지만 정리합니다.`);
  }
  const done = await findDone(year);
  if (done) return { status: "already_done", year, backupFile: done.backupFile };

  const range = kstYearRange(year);
  if (options.dryRun) return { status: "dry_run", year, ...(await countTargets(range)) };

  // 2~3. 백업과 확인
  const rows = await listExportRows(null, range);
  const buffer = await buildSubmissionWorkbook({
    periodLabel: `${year}년`,
    scopeLabel: "전체",
    rangeText: `${year}-01-01 ~ ${year}-12-31`,
    generatedAt: now,
    rows,
  });
  const names = backupFileNames(year, now);
  const backupFile = await writeBackupFile(names.name, names.fallbackName, buffer);
  const savedRows = await countSubmissionRows(await readBackupFile(backupFile));
  if (savedRows !== rows.length) {
    throw new Error(`백업 확인 실패: 파일 ${savedRows}행, DB ${rows.length}건. 아무것도 지우지 않았습니다.`);
  }
  logger.info({ year, backupFile, rowCount: rows.length }, "연간 정리 백업을 저장하고 확인했습니다.");

  // 4. 한 트랜잭션으로 지우고 기록
  const outcome = await db()
    .transaction()
    .execute(async (trx) => {
      await sql`SELECT pg_advisory_xact_lock(hashtext(${LOCK_KEY}))`.execute(trx);
      if (await findDone(year, trx)) return null;

      const { count } = await trx
        .selectFrom("submissions")
        .select((eb) => eb.fn.countAll<string>().as("count"))
        .where("submittedAt", ">=", range.start)
        .where("submittedAt", "<", range.end)
        .executeTakeFirstOrThrow();
      if (Number(count) !== rows.length) {
        throw new Error(`백업 뒤 제출 건수가 바뀌었습니다(${rows.length} → ${count}). 아무것도 지우지 않았습니다.`);
      }

      const photos = await trx
        .deleteFrom("submission_photos")
        .where("submissionId", "in", (eb) =>
          eb
            .selectFrom("submissions")
            .select("id")
            .where("submittedAt", ">=", range.start)
            .where("submittedAt", "<", range.end),
        )
        .returning(["storagePath", "thumbPath"])
        .execute();
      const memoResult = await trx
        .updateTable("submissions")
        .set({ memo: null })
        .where("submittedAt", ">=", range.start)
        .where("submittedAt", "<", range.end)
        .where("memo", "is not", null)
        .executeTakeFirst();
      const counts: CleanupCounts = {
        submissions: rows.length,
        memos: Number(memoResult.numUpdatedRows),
        photos: photos.length,
      };
      await writeAuditLog(trx, null, {
        action: "submission.cleanup",
        classId: null,
        details: { year, ...counts, backupFile },
      });
      const paths = photos.flatMap((p) => (p.thumbPath ? [p.storagePath, p.thumbPath] : [p.storagePath]));
      return { counts, paths };
    });
  if (!outcome) {
    // 다른 실행이 먼저 끝냈습니다. 방금 만든 백업은 남겨 둡니다(지우지 않음).
    return { status: "already_done", year, backupFile: (await findDone(year))?.backupFile ?? null };
  }

  // 5. NAS 파일
  const failed = await removeFiles(outcome.paths);
  if (failed.length > 0) {
    logger.error({ year, failedCount: failed.length, failed }, "연간 정리: 지우지 못한 사진 파일이 있습니다.");
  }
  logger.info({ year, backupFile, ...outcome.counts, fileErrors: failed.length }, "연간 정리를 마쳤습니다.");
  return { status: "done", year, backupFile, fileErrors: failed.length, ...outcome.counts };
}
