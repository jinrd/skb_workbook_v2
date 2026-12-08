/**
 * 연간 정리 배치를 손으로 돌립니다(관리 작업용, 2026-12-08). 평소에는 1월 1일 0시(KST) 예약 작업이 돕니다.
 * 사용법: pnpm cleanup:submissions <연도> [--dry-run]
 *   --dry-run: 지울 건수만 보여 주고 아무것도 쓰거나 지우지 않습니다. 먼저 이것으로 확인합니다.
 * 운영 DB에서 돌리기 전에는 DB를 백업합니다(data-safety.md).
 */
import { db } from "@/lib/db";
import { runYearlyCleanup } from "@/lib/yearly-cleanup";

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const yearText = args.find((a) => /^\d{4}$/.test(a));
  if (!yearText) {
    console.error("사용법: pnpm cleanup:submissions <연도> [--dry-run]");
    process.exitCode = 1;
    return;
  }
  const result = await runYearlyCleanup(Number(yearText), { now: new Date(), dryRun });
  switch (result.status) {
    case "already_done":
      console.log(`${result.year}년은 이미 정리했습니다. 백업 파일: ${result.backupFile ?? "알 수 없음"}`);
      break;
    case "dry_run":
      console.log(
        `[미리 보기] ${result.year}년: 제출 ${result.submissions}건, 메모 ${result.memos}건, 사진 ${result.photos}장을 정리합니다. 아무것도 바꾸지 않았습니다.`,
      );
      break;
    case "done":
      console.log(
        `${result.year}년 정리 완료: 제출 ${result.submissions}건, 메모 ${result.memos}건, 사진 ${result.photos}장. 백업 파일: ${result.backupFile}`,
      );
      if (result.fileErrors > 0) console.log(`지우지 못한 사진 파일 ${result.fileErrors}개(서버 로그 확인)`);
      break;
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db().destroy());
