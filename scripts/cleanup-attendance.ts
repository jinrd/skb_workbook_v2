/**
 * 월간 출석 정리 배치를 손으로 돌립니다(관리 작업용, 2026-12-08). 평소에는 매월 1일 0시(KST) 예약 작업이 돕니다.
 * 사용법: pnpm cleanup:attendance <YYYY-MM> [--dry-run]
 *   --dry-run: 지울 건수만 보여 주고 아무것도 쓰거나 지우지 않습니다. 먼저 이것으로 확인합니다.
 * 운영 DB에서 돌리기 전에는 DB를 백업합니다(data-safety.md).
 */
import { runAttendanceCleanup } from "@/lib/attendance-cleanup";
import { db } from "@/lib/db";

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const m = /^(\d{4})-(\d{2})$/.exec(args.find((a) => !a.startsWith("--")) ?? "");
  if (!m) {
    console.error("사용법: pnpm cleanup:attendance <YYYY-MM> [--dry-run]");
    process.exitCode = 1;
    return;
  }
  const result = await runAttendanceCleanup({ year: Number(m[1]), month: Number(m[2]) }, { now: new Date(), dryRun });
  const label = `${result.year}-${String(result.month).padStart(2, "0")}`;
  switch (result.status) {
    case "already_done":
      console.log(`${label}은 이미 정리했습니다. 백업 파일: ${result.backupFile ?? "알 수 없음"}`);
      break;
    case "nothing":
      console.log(`${label}에는 정리할 출석이 없습니다.`);
      break;
    case "dry_run":
      console.log(`[미리 보기] ${label}: 출석 ${result.attendances}건을 정리합니다. 아무것도 바꾸지 않았습니다.`);
      break;
    case "done":
      console.log(`${label} 정리 완료: 출석 ${result.attendances}건. 백업 파일: ${result.backupFile}`);
      break;
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db().destroy());
