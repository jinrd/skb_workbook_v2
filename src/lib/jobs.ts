import { PgBoss } from "pg-boss";
import { ATTENDANCE_CLEANUP_CRON } from "./attendance-cleanup-rules";
import { runPendingAttendanceCleanups } from "./attendance-cleanup";
import { AUTO_EXIT_CRON } from "./attendance-rules";
import { closeEndedAttendances } from "./attendance";
import { env } from "./env";
import { logger } from "./logger";
import { runYearlyCleanup } from "./yearly-cleanup";
import { cleanupTargetYear, YEARLY_CLEANUP_CRON } from "./yearly-cleanup-rules";

/**
 * 예약 작업(pg-boss, 2026-12-08 사용자 결정). 서버가 시작할 때 instrumentation.ts의 register에서 한 번 시작합니다.
 * pg-boss는 같은 DB의 "pgboss" schema에 자기 테이블을 만들고 관리합니다(앱 마이그레이션과 별개).
 * 예약은 DB에 한 번만 저장되므로 서버가 여러 개여도 작업은 한 번만 돕니다.
 * 연간 정리 배치(1월 1일)도 여기서 돕니다.
 */

const AUTO_EXIT_QUEUE = "attendance-auto-exit";
const YEARLY_CLEANUP_QUEUE = "submission-yearly-cleanup";
const ATTENDANCE_CLEANUP_QUEUE = "attendance-monthly-cleanup";

const globalForJobs = globalThis as unknown as { pgBoss?: Promise<PgBoss> };

async function start(): Promise<PgBoss> {
  const boss = new PgBoss({
    connectionString: env().DATABASE_URL,
    schema: "pgboss",
    // 작업이 하루 몇 번뿐이라 연결은 조금만 씁니다(앱 Pool과 별도).
    max: 2,
    application_name: "skb-jobs",
  });
  boss.on("error", (err) => logger.error({ err, source: "jobs" }, "예약 작업 처리 중 에러"));
  await boss.start();

  await boss.createQueue(AUTO_EXIT_QUEUE);
  await boss.work(AUTO_EXIT_QUEUE, async () => {
    const count = await closeEndedAttendances(new Date());
    logger.info({ job: AUTO_EXIT_QUEUE, count }, "수업이 끝난 학생을 자동 퇴실했습니다.");
    return { count };
  });
  // 매일 밤 10시(KST). 서버가 꺼져 있어 놓친 실행은 켜질 때 한 번 돕니다(missed: once).
  // 10시 넘어 끝나는 수업은 다음 날 처리되지만 퇴실 시각은 그 수업의 제출 마감으로 적힙니다.
  await boss.schedule(AUTO_EXIT_QUEUE, AUTO_EXIT_CRON, null, { tz: "Asia/Seoul", missed: "once" });

  // 연간 정리(매년 1월 1일 0시 KST, 2년 전 한 해). 백업 확인에 실패하면 아무것도 지우지 않고 오류를 던지며,
  // pg-boss가 1시간 간격으로 3번까지 다시 시도합니다. 이미 정리한 해는 건너뛰므로 몇 번 돌아도 안전합니다.
  await boss.createQueue(YEARLY_CLEANUP_QUEUE, {
    retryLimit: 3,
    retryDelay: 3600,
    expireInSeconds: 3 * 3600,
  });
  await boss.work(YEARLY_CLEANUP_QUEUE, async () => {
    const now = new Date();
    try {
      return await runYearlyCleanup(cleanupTargetYear(now), { now });
    } catch (err) {
      logger.error({ err, job: YEARLY_CLEANUP_QUEUE }, "연간 정리에 실패했습니다. 지우기 전에 실패했으면 아무것도 지우지 않았습니다.");
      throw err;
    }
  });
  await boss.schedule(YEARLY_CLEANUP_QUEUE, YEARLY_CLEANUP_CRON, null, { tz: "Asia/Seoul", missed: "once" });

  // 월간 출석 정리(매월 1일 0시 KST, 1년 지난 달). 제출 정리와 같은 재시도 규칙입니다. 놓친 달은 한꺼번에 따라잡고,
  // 이미 정리한 달은 건너뛰므로 몇 번 돌아도 안전합니다.
  await boss.createQueue(ATTENDANCE_CLEANUP_QUEUE, {
    retryLimit: 3,
    retryDelay: 3600,
    expireInSeconds: 3 * 3600,
  });
  await boss.work(ATTENDANCE_CLEANUP_QUEUE, async () => {
    try {
      const results = await runPendingAttendanceCleanups(new Date());
      return { months: results.length };
    } catch (err) {
      logger.error({ err, job: ATTENDANCE_CLEANUP_QUEUE }, "출석 정리에 실패했습니다. 지우기 전에 실패했으면 아무것도 지우지 않았습니다.");
      throw err;
    }
  });
  await boss.schedule(ATTENDANCE_CLEANUP_QUEUE, ATTENDANCE_CLEANUP_CRON, null, { tz: "Asia/Seoul", missed: "once" });

  logger.info({ jobs: [AUTO_EXIT_QUEUE, YEARLY_CLEANUP_QUEUE, ATTENDANCE_CLEANUP_QUEUE] }, "예약 작업을 시작했습니다.");
  return boss;
}

/** 예약 작업을 시작합니다. 여러 번 불러도(개발 중 HMR) 한 번만 시작합니다. */
export function startJobs(): Promise<PgBoss> {
  globalForJobs.pgBoss ??= start().catch((err: unknown) => {
    globalForJobs.pgBoss = undefined;
    throw err;
  });
  return globalForJobs.pgBoss;
}
