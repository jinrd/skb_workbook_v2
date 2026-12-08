/**
 * 출석(입실·퇴실) 규칙(순수 함수). 화면·Excel·테스트가 같이 씁니다.
 *
 * - 학생이 [퇴실하기]를 누르면 그 시각이 퇴실(manual)입니다.
 * - 퇴실하지 않은 학생은 수업의 제출 마감(closesAt = 수업 끝 + 제출 유예)에 자동 퇴실(auto)합니다(v1과 같음).
 *   DB에는 매일 밤 10시(KST) 작업이 적어 넣습니다(2026-12-08 사용자 결정). 그 사이에도 화면이 같은 값을
 *   보이도록, 마감이 지났는데 아직 적히지 않은 행은 여기서 자동 퇴실로 계산합니다.
 */

export type ExitSource = "manual" | "auto";

export const EXIT_SOURCE_LABELS: Record<ExitSource, string> = {
  manual: "직접",
  auto: "수업 끝 자동",
};

export type AttendanceTimes = {
  entryAt: Date;
  closesAt: Date;
  exitAt: Date | null;
  exitSource: string | null;
};

export type EffectiveExit =
  /** 아직 수업 중(마감 전, 퇴실 안 함) */
  | { status: "in_class" }
  | { status: "exited"; exitAt: Date; source: ExitSource };

/** 화면에 보여 줄 퇴실. 마감이 지났는데 DB에 아직 없으면 마감 시각의 자동 퇴실로 봅니다. */
export function effectiveExit(row: AttendanceTimes, now: Date): EffectiveExit {
  if (row.exitAt) {
    return { status: "exited", exitAt: row.exitAt, source: row.exitSource === "manual" ? "manual" : "auto" };
  }
  if (now >= row.closesAt) return { status: "exited", exitAt: row.closesAt, source: "auto" };
  return { status: "in_class" };
}

/** 머문 시간(초). 퇴실이 입실보다 앞서면 0 */
export function staySeconds(entryAt: Date, exitAt: Date): number {
  return Math.max(0, Math.floor((exitAt.getTime() - entryAt.getTime()) / 1000));
}

/** 초 → "1시간 25분", "40분", "1분 미만" */
export function formatStay(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return "1분 미만";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}분`;
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`;
}

/** 매일 자동 퇴실 작업을 도는 시각(KST cron). 학원 문 닫는 밤 10시(2026-12-08 사용자 결정) */
export const AUTO_EXIT_CRON = "0 22 * * *";
