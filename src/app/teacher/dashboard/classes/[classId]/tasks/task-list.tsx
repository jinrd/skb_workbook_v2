"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { ChevronDown, ChevronUp, EyeOff, MoreHorizontal, Pencil, Plus, RotateCcw } from "lucide-react";
import type { PracticeTask } from "@/lib/practice-tasks";
import { TASK_NAME_MAX } from "@/lib/task-schemas";
import { formatKstDate } from "@/lib/time";
import {
  describedBy,
  FieldError,
  FormCard,
  inputClass,
  ResetOnLeave,
} from "../../class-form-fields";
import {
  addTaskAction,
  hideTaskAction,
  moveTaskAction,
  renameTaskAction,
  unhideTaskAction,
  type AddTaskState,
  type RenameTaskState,
} from "./actions";

/** 아이콘만 있는 버튼(44px 정사각형). 이름은 aria-label로 읽힙니다. */
const ICON_BUTTON = "btn-secondary size-11 shrink-0 px-0";

/**
 * 학생 제출 화면에 보이는 과제. 번호는 학생 화면에 나오는 순서입니다.
 * 한 줄 = [순서][이름] … [위로][아래로][이름 고치기][숨기기]. 이름 고치기는 줄 아래에 펼칩니다.
 */
export function ActiveTaskList({
  classId,
  tasks,
  editable,
}: {
  classId: string;
  tasks: PracticeTask[];
  editable: boolean;
}) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  // 모바일에서 [⋯]로 펼친 줄. PC는 항상 펼쳐 보입니다.
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <ol className="panel divide-y">
      {tasks.map((task, index) => (
        <li key={task.id} className="flex flex-col gap-3 px-4 py-3 md:px-6">
          <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-3">
            <span className="w-6 shrink-0 text-sm text-muted tabular-nums" aria-hidden>
              {index + 1}
            </span>
            <span className="min-w-0 flex-1 text-base font-medium break-words">{task.name}</span>
            {editable && (
              <>
                {/* 모바일: 이름 줄에 ↑↓와 [⋯], 두 작업 버튼은 [⋯]를 누르면 아래에 같은 폭 2열로 펼침. PC: 전부 한 줄 */}
                <div className="flex shrink-0 gap-2 md:order-2">
                  <MoveButton
                    classId={classId}
                    task={task}
                    direction="up"
                    disabled={index === 0}
                  />
                  <MoveButton
                    classId={classId}
                    task={task}
                    direction="down"
                    disabled={index === tasks.length - 1}
                  />
                  <button
                    type="button"
                    aria-label={`${task.name} 작업 더보기`}
                    aria-expanded={openId === task.id}
                    aria-controls={`task-actions-${task.id}`}
                    onClick={() => setOpenId(openId === task.id ? null : task.id)}
                    className={`${ICON_BUTTON} md:hidden`}
                  >
                    <MoreHorizontal aria-hidden className="size-5" />
                  </button>
                </div>
                <div
                  id={`task-actions-${task.id}`}
                  className={`${openId === task.id ? "grid" : "hidden"} w-full grid-cols-2 gap-2 md:order-3 md:flex md:w-auto`}
                >
                  <button
                    type="button"
                    aria-expanded={renamingId === task.id}
                    onClick={() => setRenamingId(renamingId === task.id ? null : task.id)}
                    className="btn-secondary w-full whitespace-nowrap md:w-auto"
                  >
                    <Pencil aria-hidden className="size-4" />
                    이름 고치기
                  </button>
                  <form action={hideTaskAction.bind(null, classId, task.id)}>
                    <SubmitButton
                      className="btn-secondary w-full whitespace-nowrap md:w-auto"
                      icon={<EyeOff aria-hidden className="size-4" />}
                      label="숨기기"
                      pendingLabel="숨기는 중…"
                    />
                  </form>
                </div>
              </>
            )}
          </div>
          {renamingId === task.id && (
            <RenameForm
              // 이름이 바뀌면 칸을 새 이름으로 다시 채웁니다(ui.md: defaultValue에는 key).
              key={task.name}
              classId={classId}
              task={task}
              onClose={() => setRenamingId(null)}
            />
          )}
        </li>
      ))}
    </ol>
  );
}

function MoveButton({
  classId,
  task,
  direction,
  disabled,
}: {
  classId: string;
  task: PracticeTask;
  direction: "up" | "down";
  disabled: boolean;
}) {
  const Icon = direction === "up" ? ChevronUp : ChevronDown;
  return (
    <form action={moveTaskAction.bind(null, classId, task.id, direction)}>
      <MoveSubmit
        disabled={disabled}
        label={`${task.name} ${direction === "up" ? "위로" : "아래로"}`}
        icon={<Icon aria-hidden className="size-5" />}
      />
    </form>
  );
}

function MoveSubmit({
  disabled,
  label,
  icon,
}: {
  disabled: boolean;
  label: string;
  icon: React.ReactNode;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={disabled || pending}
      aria-label={label}
      title={label}
      className={ICON_BUTTON}
    >
      {icon}
    </button>
  );
}

function RenameForm({
  classId,
  task,
  onClose,
}: {
  classId: string;
  task: PracticeTask;
  onClose: () => void;
}) {
  const [state, formAction, pending] = useActionState<RenameTaskState, FormData>(
    async (prev, formData) => {
      const result = await renameTaskAction(classId, task.id, prev, formData);
      if (result.done) onClose();
      return result;
    },
    {},
  );
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus();
  }, [state]);

  const inputId = `task-name-${task.id}`;
  const errorId = `${inputId}-error`;
  const errors = state.error ? [state.error] : undefined;

  return (
    <form action={formAction} className="flex flex-col gap-2 rounded-lg bg-secondary p-3 md:p-4">
      <label htmlFor={inputId} className="text-sm font-medium">
        새 과제 이름
      </label>
      <div className="flex flex-col gap-2 md:flex-row">
        <input
          ref={inputRef}
          id={inputId}
          name="name"
          type="text"
          required
          maxLength={TASK_NAME_MAX}
          autoComplete="off"
          defaultValue={state.name ?? task.name}
          aria-invalid={errors ? true : undefined}
          aria-describedby={describedBy(errorId, !!errors)}
          className={`${inputClass} md:flex-1`}
        />
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1 md:flex-none">
            취소
          </button>
          <button type="submit" disabled={pending} className="btn-primary flex-1 md:flex-none">
            {pending ? "저장 중…" : "저장"}
          </button>
        </div>
      </div>
      <FieldError id={errorId} messages={errors} />
      <p className="field-help">지난 기록도 새 이름으로 보입니다.</p>
    </form>
  );
}

/** 숨긴 과제. 학생 제출 화면에는 보이지 않고, 지난 기록에는 그대로 남아 있습니다. */
export function HiddenTaskList({
  classId,
  tasks,
  editable,
}: {
  classId: string;
  tasks: PracticeTask[];
  editable: boolean;
}) {
  return (
    <section aria-labelledby="hidden-tasks-title" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 id="hidden-tasks-title" className="text-base font-semibold">
          숨긴 과제 {tasks.length}개
        </h2>
        <p className="text-sm text-muted">
          학생 제출 화면에는 보이지 않습니다. 지난 기록과 분석에는 그대로 남아 있습니다.
        </p>
      </div>
      <ul className="panel divide-y">
        {tasks.map((task) => (
          <li
            key={task.id}
            className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 md:px-6"
          >
            <div className="flex min-w-0 flex-col">
              <span className="text-base break-words text-secondary-foreground">{task.name}</span>
              {task.hiddenAt && (
                <span className="text-xs text-muted tabular-nums">
                  {formatKstDate(task.hiddenAt)} 숨김
                </span>
              )}
            </div>
            {editable && (
              <form action={unhideTaskAction.bind(null, classId, task.id)}>
                <SubmitButton
                  className="btn-secondary"
                  icon={<RotateCcw aria-hidden className="size-4" />}
                  label="다시 쓰기"
                  pendingLabel="되살리는 중…"
                />
              </form>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function SubmitButton({
  className,
  label,
  pendingLabel,
  icon,
}: {
  className: string;
  label: string;
  pendingLabel: string;
  icon?: React.ReactNode;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className}>
      {icon}
      {pending ? pendingLabel : label}
    </button>
  );
}

/** 과제 추가 카드. 추가하면 맨 아래에 붙습니다. 목록이 바뀌면 부모가 key를 바꿔 빈 칸으로 돌아옵니다. */
export function AddTaskCard({ classId }: { classId: string }) {
  return (
    <FormCard
      id="add-task"
      title="과제 추가"
      description="학생이 제출할 때 고르는 연습 과제입니다. 새 과제는 맨 아래에 붙습니다."
    >
      <ResetOnLeave>
        <AddTaskForm classId={classId} />
      </ResetOnLeave>
    </FormCard>
  );
}

function AddTaskForm({ classId }: { classId: string }) {
  const [state, formAction, pending] = useActionState<AddTaskState, FormData>(
    addTaskAction.bind(null, classId),
    { fieldErrors: {} },
  );
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (state.fieldErrors.name) inputRef.current?.focus();
  }, [state]);

  const errors = state.fieldErrors.name;

  return (
    <form action={formAction} className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor="new-task-name" className="text-sm font-medium">
          과제 이름
        </label>
        <span id="new-task-name-help" className="field-help">
          {TASK_NAME_MAX}자까지
        </span>
      </div>
      <div className="flex flex-col gap-4 md:flex-row md:gap-2">
        <input
          ref={inputRef}
          id="new-task-name"
          name="name"
          type="text"
          required
          maxLength={TASK_NAME_MAX}
          autoComplete="off"
          placeholder="예: 커트 기본"
          defaultValue={state.name}
          aria-invalid={errors ? true : undefined}
          aria-describedby={describedBy("new-task-name-error", !!errors, "new-task-name-help")}
          className={`${inputClass} md:flex-1`}
        />
        <button type="submit" disabled={pending} className="btn-primary">
          <Plus aria-hidden className="size-4" />
          {pending ? "추가 중…" : "추가"}
        </button>
      </div>
      <FieldError id="new-task-name-error" messages={errors} />
      {state.error && (
        <p role="alert" className="field-error">
          {state.error}
        </p>
      )}
    </form>
  );
}
