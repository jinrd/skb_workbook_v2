import "server-only";
import { sql } from "kysely";
import type { StaffSession } from "./authz";
import { db } from "./db";
import { findNextWindow, type ScheduleSlot, type SubmitWindow } from "./schedule";
import { compareToday, todayWindows, type TodayWindow } from "./today-classes-rules";

/**
 * 오늘 수업 화면용 조회(2026-12-08). 운영 중인 반 중 KST 오늘 시간표가 있는 반의 수업 카드와 숫자를 돌려줍니다.
 * 관리자는 모든 반, 강사는 담당 반만입니다(보관된 반은 입장·제출이 막혀 제외). 학생 이름은 읽지 않고 인원 수만 셉니다.
 * 반마다 쿼리하지 않고 반 목록·시간표·출석·제출·명단을 각각 한 번에 가져옵니다.
 */

export type TodayClassCard = TodayWindow & {
  classId: string;
  className: string;
  /** 지금 이 반에 등록된 학생 수 */
  rosterCount: number;
  /** 이 수업에 입실한 학생 수 */
  enteredCount: number;
  /** 입실한 학생 중 퇴실한 수(마감이 지난 자동 퇴실 포함) */
  exitedCount: number;
  /** 이 수업에 낸 제출 건수 */
  submissionCount: number;
};

export type TodayClassesResult = {
  cards: TodayClassCard[];
  /** 오늘 진행할 수업이 더 없을 때 보여 줄 다음 수업. 없으면 null */
  next: { className: string; window: SubmitWindow } | null;
  /** 접근할 수 있는 운영 중인 반 수(0이면 "담당 반이 없습니다" 안내) */
  classCount: number;
};

export async function listTodayClasses(session: StaffSession, now: Date): Promise<TodayClassesResult> {
  const classes = await db()
    .selectFrom("classes")
    .select(["id", "name", "preEntryMinutes", "gracePeriodMinutes"])
    .where("archivedAt", "is", null)
    .$if(session.role !== "admin", (qb) =>
      qb.where("id", "in", (eb) =>
        eb.selectFrom("class_teachers").select("class_teachers.classId").where("class_teachers.userId", "=", session.userId),
      ),
    )
    .orderBy("name")
    .execute();
  if (classes.length === 0) return { cards: [], next: null, classCount: 0 };

  const classIds = classes.map((c) => c.id);
  const schedules = await db()
    .selectFrom("class_schedules")
    .select(["classId", "weekday", "startMinute", "endMinute"])
    .where("classId", "in", classIds)
    .execute();
  const slotsByClass = new Map<string, ScheduleSlot[]>();
  for (const s of schedules) {
    const list = slotsByClass.get(s.classId) ?? [];
    list.push({ weekday: s.weekday, startMinute: s.startMinute, endMinute: s.endMinute });
    slotsByClass.set(s.classId, list);
  }

  type Pending = { classId: string; className: string; window: TodayWindow };
  const pending: Pending[] = [];
  let next: TodayClassesResult["next"] = null;
  for (const c of classes) {
    const slots = slotsByClass.get(c.id) ?? [];
    const settings = { preEntryMinutes: c.preEntryMinutes, gracePeriodMinutes: c.gracePeriodMinutes };
    for (const window of todayWindows(slots, settings, now)) pending.push({ classId: c.id, className: c.name, window });
    const candidate = findNextWindow(slots, settings, now);
    if (candidate && (!next || candidate.opensAt < next.window.opensAt)) next = { className: c.name, window: candidate };
  }

  const starts = [...new Set(pending.map((p) => p.window.classStart.getTime()))].map((t) => new Date(t));
  const todayClassIds = [...new Set(pending.map((p) => p.classId))];
  const key = (classId: string, start: Date) => `${classId}|${start.getTime()}`;

  const attendance = new Map<string, { entered: number; exited: number }>();
  const submissions = new Map<string, number>();
  const roster = new Map<string, number>();
  if (pending.length > 0) {
    const [attRows, subRows, rosterRows] = await Promise.all([
      db()
        .selectFrom("attendances")
        .select((eb) => [
          "classId",
          "classStart",
          eb.fn.countAll<string>().as("entered"),
          // 퇴실 기록이 있거나 제출 마감이 지났으면 퇴실로 셉니다(밤 10시 작업 전에도 화면과 같은 규칙, attendance-rules.ts).
          sql<string>`count(*) filter (where "exitAt" is not null or "closesAt" <= ${now})`.as("exited"),
        ])
        .where("classId", "in", todayClassIds)
        .where("classStart", "in", starts)
        .groupBy(["classId", "classStart"])
        .execute(),
      db()
        .selectFrom("submissions")
        .select((eb) => ["classId", "classStart", eb.fn.countAll<string>().as("count")])
        .where("classId", "in", todayClassIds)
        .where("classStart", "in", starts)
        .groupBy(["classId", "classStart"])
        .execute(),
      db()
        .selectFrom("class_students")
        .select((eb) => ["classId", eb.fn.countAll<string>().as("count")])
        .where("classId", "in", todayClassIds)
        .where("removedAt", "is", null)
        .groupBy("classId")
        .execute(),
    ]);
    for (const r of attRows) attendance.set(key(r.classId, r.classStart), { entered: Number(r.entered), exited: Number(r.exited) });
    for (const r of subRows) submissions.set(key(r.classId, r.classStart), Number(r.count));
    for (const r of rosterRows) roster.set(r.classId, Number(r.count));
  }

  const cards = pending
    .map(({ classId, className, window }): TodayClassCard => {
      const k = key(classId, window.classStart);
      return {
        ...window,
        classId,
        className,
        rosterCount: roster.get(classId) ?? 0,
        enteredCount: attendance.get(k)?.entered ?? 0,
        exitedCount: attendance.get(k)?.exited ?? 0,
        submissionCount: submissions.get(k) ?? 0,
      };
    })
    .sort((a, b) => compareToday(a, b) || a.className.localeCompare(b.className, "ko"));

  return { cards, next, classCount: classes.length };
}
