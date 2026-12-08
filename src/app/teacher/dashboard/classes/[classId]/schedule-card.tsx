"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Plus, Trash2 } from "lucide-react";
import type { ClassSchedule } from "@/lib/class-schedules";
import {
  formatRange,
  WEEKDAY_LABELS,
  WEEKDAY_ORDER,
} from "@/lib/schedule";
import {
  describedBy,
  FieldError,
  FormCard,
  inputClass,
  ResetOnLeave,
} from "../class-form-fields";
import {
  addScheduleAction,
  removeScheduleAction,
  type AddScheduleState,
} from "./schedule-actions";

/**
 * 반 상세의 "시간표" 카드. 강사에게는 목록만, 관리자에게는 삭제 버튼과 추가 칸을 보여 줍니다.
 * editable이 false면(강사, 보관된 반) 고치는 칸을 숨깁니다. 서버 액션도 다시 확인합니다.
 */
export function ScheduleCard({
  classId,
  schedules,
  preEntryMinutes,
  gracePeriodMinutes,
  editable,
}: {
  classId: string;
  schedules: ClassSchedule[];
  preEntryMinutes: number;
  gracePeriodMinutes: number;
  editable: boolean;
}) {
  return (
    <FormCard
      id="class-schedule"
      title="시간표"
      description={`학생은 수업 시작 ${preEntryMinutes}분 전부터 끝난 뒤 ${gracePeriodMinutes}분까지 실습을 제출할 수 있습니다.`}
      bodyClassName=""
    >
      {schedules.length === 0 ? (
        <p className="px-4 py-4 text-sm text-muted md:px-6">
          아직 시간표가 없습니다. 시간표가 없으면 학생이 제출할 수 없습니다.
          {editable && " 아래에서 수업 요일과 시간을 추가하세요."}
        </p>
      ) : (
        <ul className="divide-y">
          {schedules.map((slot) => {
            const label = `${WEEKDAY_LABELS[slot.weekday]}요일 ${formatRange(slot)}`;
            return (
              <li
                key={slot.id}
                className="flex min-h-15 items-center justify-between gap-4 px-4 py-2 md:px-6"
              >
                <span className="flex items-baseline gap-3 text-sm">
                  <span className="w-5 font-semibold">
                    {WEEKDAY_LABELS[slot.weekday]}
                  </span>
                  <span className="tabular-nums text-secondary-foreground">
                    {formatRange(slot)}
                  </span>
                </span>
                {editable && (
                  <form action={removeScheduleAction.bind(null, classId, slot.id)}>
                    <RemoveButton label={label} />
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {editable && (
        <div className="border-t px-4 py-4 md:px-6">
          {/* 추가에 성공하면 목록이 바뀌어 key가 바뀌고, 고른 요일·시각과 오류가 처음 상태로 돌아갑니다. */}
          <ResetOnLeave>
            <AddScheduleForm
              key={schedules.map((s) => s.id).join(",")}
              classId={classId}
            />
          </ResetOnLeave>
        </div>
      )}
    </FormCard>
  );
}

function RemoveButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-label={`${label} 지우기`}
      className="btn-secondary"
    >
      <Trash2 aria-hidden className="size-4" />
      {pending ? "지우는 중…" : "지우기"}
    </button>
  );
}

const initialState: AddScheduleState = { fieldErrors: {} };

function AddScheduleForm({ classId }: { classId: string }) {
  const [state, formAction, pending] = useActionState(
    addScheduleAction.bind(null, classId),
    initialState,
  );
  const values = state.values;
  const errors = state.fieldErrors;

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <fieldset
        className="flex flex-col gap-1.5"
        aria-describedby={describedBy("schedule-weekdays-error", !!errors.weekdays, "schedule-weekdays-help")}
      >
        {/* legend는 fieldset의 첫 자식이어야 묶음 이름으로 읽힙니다. */}
        <legend className="mb-1.5 text-sm font-medium">시간표 추가</legend>
        <p id="schedule-weekdays-help" className="field-help">
          요일을 여러 개 고르면 같은 시간으로 한 번에 추가합니다.
        </p>
        {/* 모바일은 7칸 격자로 한 줄에 둡니다(칸 높이는 44px 그대로). */}
        <div className="grid grid-cols-7 gap-1.5 md:flex md:flex-wrap md:gap-2">
          {WEEKDAY_ORDER.map((weekday) => (
            <label
              key={weekday}
              className="inline-flex min-h-11 cursor-pointer md:min-w-11 items-center justify-center rounded-lg border border-border-strong bg-card text-sm font-medium text-secondary-foreground transition-colors hover:bg-secondary md:px-3 has-checked:border-primary has-checked:bg-primary-soft has-checked:text-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
            >
              <input
                type="checkbox"
                name="weekdays"
                value={weekday}
                defaultChecked={values?.weekdays.includes(String(weekday))}
                className="sr-only"
              />
              {WEEKDAY_LABELS[weekday]}
            </label>
          ))}
        </div>
        <FieldError id="schedule-weekdays-error" messages={errors.weekdays} />
      </fieldset>

      <div className="flex flex-col gap-3 md:flex-row md:items-start">
        <TimeField
          id="schedule-start"
          name="startTime"
          label="시작"
          defaultValue={values?.startTime}
          errors={errors.startTime}
        />
        <TimeField
          id="schedule-end"
          name="endTime"
          label="종료"
          defaultValue={values?.endTime}
          errors={errors.endTime}
        />
        <button
          type="submit"
          disabled={pending}
          className="btn-secondary md:mt-[26px]"
        >
          <Plus aria-hidden className="size-4" />
          {pending ? "추가 중…" : "추가"}
        </button>
      </div>

      {state.error && (
        <p role="alert" className="field-error">
          {state.error}
        </p>
      )}
    </form>
  );
}

function TimeField({
  id,
  name,
  label,
  defaultValue,
  errors,
}: {
  id: string;
  name: string;
  label: string;
  defaultValue?: string;
  errors?: string[];
}) {
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-1.5 md:w-40">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type="time"
        required
        step={60}
        defaultValue={defaultValue}
        aria-invalid={errors ? true : undefined}
        aria-describedby={describedBy(errorId, !!errors)}
        className={inputClass}
      />
      <FieldError id={errorId} messages={errors} />
    </div>
  );
}
