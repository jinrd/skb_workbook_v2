import type { ScheduleSlot, SubmitWindow } from "./schedule";
import { kstMidnight, toKstParts } from "./time";

/**
 * 오늘 수업 계산(순수 함수, 2026-12-08). 화면은 KST 오늘의 시간표를 수업 카드로 보여 주고,
 * 각 수업이 지금 어느 단계인지 글자로 알립니다. 시각은 모두 KST 기준이고 서버 시간대에 의존하지 않습니다(timezone.md).
 */

/** 시작 전 → 입장 가능 → 수업 중 → 제출 마감 전 → 끝남 */
export type TodayStatus = "before" | "open" | "running" | "grace" | "ended";

export const TODAY_STATUS_LABELS: Record<TodayStatus, string> = {
  before: "시작 전",
  open: "입장 가능",
  running: "수업 중",
  grace: "제출 마감 전",
  ended: "끝남",
};

export type TodayWindow = SubmitWindow & { status: TodayStatus };

/** 이 수업 창이 now에 어느 단계인지. 경계 시각은 다음 단계로 넘어갑니다(opensAt·classStart·classEnd·closesAt). */
export function statusAt(w: Pick<SubmitWindow, "opensAt" | "classStart" | "classEnd" | "closesAt">, now: Date): TodayStatus {
  if (now < w.opensAt) return "before";
  if (now < w.classStart) return "open";
  if (now < w.classEnd) return "running";
  if (now < w.closesAt) return "grace";
  return "ended";
}

/**
 * KST 오늘의 수업 창 목록(시작 시각순). 어제 수업이 자정을 넘어 제출 마감 전이면(예: 23:00~24:00 수업의 00:05)
 * 그 수업도 함께 돌려줍니다. 학생이 아직 제출할 수 있기 때문입니다.
 */
export function todayWindows(
  slots: readonly ScheduleSlot[],
  settings: { preEntryMinutes: number; gracePeriodMinutes: number },
  now: Date,
): TodayWindow[] {
  const today = toKstParts(now);
  const minuteMs = 60_000;
  const result: TodayWindow[] = [];

  for (const offset of [-1, 0]) {
    const dayStart = kstMidnight(today.year, today.month, today.day + offset);
    const weekday = (today.weekday + offset + 7) % 7;
    for (const slot of slots) {
      if (slot.weekday !== weekday) continue;
      const classStart = new Date(dayStart.getTime() + slot.startMinute * minuteMs);
      const classEnd = new Date(dayStart.getTime() + slot.endMinute * minuteMs);
      const opensAt = new Date(classStart.getTime() - settings.preEntryMinutes * minuteMs);
      const closesAt = new Date(classEnd.getTime() + settings.gracePeriodMinutes * minuteMs);
      if (offset === -1 && closesAt <= now) continue;
      const window = { slot, classStart, classEnd, opensAt, closesAt };
      result.push({ ...window, status: statusAt(window, now) });
    }
  }
  return result.sort((a, b) => a.classStart.getTime() - b.classStart.getTime());
}

/** 화면 정렬 순서: 진행 중(입장 가능·수업 중·제출 마감 전) → 시작 전 → 끝남. 같은 단계는 시작 시각순. */
const ORDER: Record<TodayStatus, number> = { running: 0, open: 0, grace: 0, before: 1, ended: 2 };

export function compareToday<T extends { status: TodayStatus; classStart: Date }>(a: T, b: T): number {
  return ORDER[a.status] - ORDER[b.status] || a.classStart.getTime() - b.classStart.getTime();
}
