import { kstMidnight, toKstParts } from "./time";

/**
 * 반 정규 시간표 계산(순수 함수). 서버·브라우저·테스트 어디서나 씁니다.
 * 시각은 모두 KST 기준 "하루 중 분"(0~1440)입니다. 서버 시간대에 의존하지 않습니다(timezone.md).
 */

export type ScheduleSlot = {
  /** 0(일)~6(토) */
  weekday: number;
  /** 00:00부터 센 분. 19:00 = 1140 */
  startMinute: number;
  /** 시작보다 큼. 자정을 넘지 않음(최대 1440 = 24:00) */
  endMinute: number;
};

export const WEEKDAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"] as const;

/** 화면에 보여 줄 요일 순서. 한국 달력처럼 월요일부터. */
export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

const pad = (n: number) => String(n).padStart(2, "0");

/** 분 → "HH:mm". 1440은 "24:00" */
export function formatMinute(minute: number): string {
  return `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`;
}

/** "HH:mm" → 분. "24:00"도 받습니다(종료 시각용). 형식이 틀리면 null */
export function parseMinute(text: string): number | null {
  const match = /^([01]\d|2[0-4]):([0-5]\d)$/.exec(text.trim());
  if (!match) return null;
  const minute = Number(match[1]) * 60 + Number(match[2]);
  return minute <= 1440 ? minute : null;
}

/** "19:00–21:00" */
export function formatRange(slot: Pick<ScheduleSlot, "startMinute" | "endMinute">): string {
  return `${formatMinute(slot.startMinute)}–${formatMinute(slot.endMinute)}`;
}

/** 월요일부터 요일 순, 같은 요일은 시작 시각 순 */
export function sortSlots<T extends ScheduleSlot>(slots: readonly T[]): T[] {
  const order = (weekday: number) => (weekday + 6) % 7; // 월=0 … 일=6
  return [...slots].sort(
    (a, b) =>
      order(a.weekday) - order(b.weekday) ||
      a.startMinute - b.startMinute ||
      a.endMinute - b.endMinute,
  );
}

/** 같은 요일에서 시간이 겹치는지. 끝과 시작이 맞닿는 것(10:00–12:00, 12:00–14:00)은 겹침이 아닙니다. */
export function slotsOverlap(a: ScheduleSlot, b: ScheduleSlot): boolean {
  return (
    a.weekday === b.weekday &&
    a.startMinute < b.endMinute &&
    b.startMinute < a.endMinute
  );
}

/**
 * 시간표 요약. 같은 시간대의 요일을 묶습니다.
 * 예) "월·수 19:00–21:00, 토 10:00–12:00". 비어 있으면 빈 문자열.
 */
export function summarizeSlots(slots: readonly ScheduleSlot[]): string {
  const groups = new Map<string, number[]>();
  for (const slot of sortSlots(slots)) {
    const key = formatRange(slot);
    const days = groups.get(key) ?? [];
    if (!days.includes(slot.weekday)) days.push(slot.weekday);
    groups.set(key, days);
  }
  // 묶음의 순서는 첫 요일 순(sortSlots 결과를 따름)입니다.
  return [...groups.entries()]
    .map(
      ([range, days]) =>
        `${days.map((d) => WEEKDAY_LABELS[d]).join("·")} ${range}`,
    )
    .join(", ");
}

export type SubmitWindow = {
  slot: ScheduleSlot;
  /** 수업 시작·종료(UTC 시각) */
  classStart: Date;
  classEnd: Date;
  /** 제출 가능 시작(수업 시작 − 입장 허용)·끝(수업 종료 + 제출 유예) */
  opensAt: Date;
  closesAt: Date;
};

/**
 * now에 열려 있는 제출 시간 창. 없으면 null입니다.
 * 창 = [수업 시작 − preEntryMinutes, 수업 종료 + gracePeriodMinutes). 끝 시각 자체는 닫힘입니다.
 * 입장 허용·제출 유예 때문에 창이 자정을 넘을 수 있어서(00:05 수업의 10분 전 = 전날 23:55)
 * 어제·오늘·내일(KST) 시간표를 모두 봅니다. 여러 창이 겹치면 수업 시작이 가장 이른 것입니다.
 */
export function findSubmitWindow(
  slots: readonly ScheduleSlot[],
  settings: { preEntryMinutes: number; gracePeriodMinutes: number },
  now: Date,
): SubmitWindow | null {
  const today = toKstParts(now);
  const minuteMs = 60_000;
  let found: SubmitWindow | null = null;

  for (const offset of [-1, 0, 1]) {
    const dayStart = kstMidnight(today.year, today.month, today.day + offset);
    const weekday = (today.weekday + offset + 7) % 7;

    for (const slot of slots) {
      if (slot.weekday !== weekday) continue;
      const classStart = new Date(dayStart.getTime() + slot.startMinute * minuteMs);
      const classEnd = new Date(dayStart.getTime() + slot.endMinute * minuteMs);
      const opensAt = new Date(classStart.getTime() - settings.preEntryMinutes * minuteMs);
      const closesAt = new Date(classEnd.getTime() + settings.gracePeriodMinutes * minuteMs);

      if (now >= opensAt && now < closesAt) {
        if (!found || classStart < found.classStart) {
          found = { slot, classStart, classEnd, opensAt, closesAt };
        }
      }
    }
  }
  return found;
}

/**
 * now 이후에 처음 열리는 제출 시간 창(opensAt > now). 시간표가 없으면 null입니다.
 * 수업 시간이 아닐 때 입장 화면에 "다음 수업"을 보여 주는 데 씁니다.
 * 같은 요일 다음 주까지(오늘부터 8일) KST 날짜로 봅니다.
 */
export function findNextWindow(
  slots: readonly ScheduleSlot[],
  settings: { preEntryMinutes: number; gracePeriodMinutes: number },
  now: Date,
): SubmitWindow | null {
  const today = toKstParts(now);
  const minuteMs = 60_000;
  let found: SubmitWindow | null = null;

  for (let offset = 0; offset <= 8; offset++) {
    const dayStart = kstMidnight(today.year, today.month, today.day + offset);
    const weekday = (today.weekday + offset) % 7;
    for (const slot of slots) {
      if (slot.weekday !== weekday) continue;
      const classStart = new Date(dayStart.getTime() + slot.startMinute * minuteMs);
      const opensAt = new Date(classStart.getTime() - settings.preEntryMinutes * minuteMs);
      if (opensAt <= now) continue;
      if (!found || opensAt < found.opensAt) {
        const classEnd = new Date(dayStart.getTime() + slot.endMinute * minuteMs);
        const closesAt = new Date(classEnd.getTime() + settings.gracePeriodMinutes * minuteMs);
        found = { slot, classStart, classEnd, opensAt, closesAt };
      }
    }
  }
  return found;
}
