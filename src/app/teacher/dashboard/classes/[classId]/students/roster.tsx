"use client";

import type { Route } from "next";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { KeyRound, UserMinus, UserPlus } from "lucide-react";
import type { ImportCandidate, RosterStudent } from "@/lib/students";
import { PIN_LENGTH, STUDENT_NAME_MAX } from "@/lib/student-schemas";
import { formatKstDate } from "@/lib/time";
import {
  describedBy,
  FieldError,
  FormCard,
  FormNotice,
  inputClass,
  ResetOnLeave,
} from "../../class-form-fields";
import {
  addNewStudentAction,
  enrollStudentAction,
  removeStudentAction,
  resetPinAction,
  type EnrollState,
  type NewStudentState,
  type ResetPinState,
} from "./actions";

/**
 * 반 명단. 한 줄 = 학생 한 명(이름, 등록일)과 [PIN 재설정][빼기].
 * 두 작업은 그 줄 아래에 펼쳐서 처리합니다(브라우저 확인창 없음, design-guide 5장).
 * 한 번에 한 줄만 펼칩니다.
 */
export function RosterList({
  classId,
  students,
  editable,
}: {
  classId: string;
  students: RosterStudent[];
  editable: boolean;
}) {
  // 펼친 줄과 작업. 명단이 바뀌면(추가·빼기) 부모가 key를 바꿔 접힌 상태로 돌아옵니다.
  const [open, setOpen] = useState<{ id: string; kind: "pin" | "remove" } | null>(null);
  // PIN을 바꾼 학생 이름. 그 줄 아래 안내를 보여 줍니다.
  const [pinDoneId, setPinDoneId] = useState<string | null>(null);

  return (
    <ul className="panel divide-y">
      {students.map((student) => {
        const expanded = open?.id === student.studentId ? open.kind : null;
        return (
          <li key={student.studentId} className="flex flex-col gap-3 px-4 py-3 md:px-6">
            <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <div className="flex min-w-0 flex-col">
                {/* 학생 상세(이 반을 고른 상태로 엶) */}
                <Link
                  href={`/teacher/dashboard/students/${student.studentId}?classId=${classId}` as Route}
                  className="truncate text-base font-medium hover:underline"
                >
                  {student.name}
                </Link>
                <span className="text-xs text-muted tabular-nums">
                  {formatKstDate(student.enrolledAt)} 등록
                </span>
              </div>
              {editable && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    aria-expanded={expanded === "pin"}
                    onClick={() => {
                      setPinDoneId(null);
                      setOpen(expanded === "pin" ? null : { id: student.studentId, kind: "pin" });
                    }}
                    className="btn-secondary"
                  >
                    <KeyRound aria-hidden className="size-4" />
                    PIN 재설정
                  </button>
                  <button
                    type="button"
                    aria-expanded={expanded === "remove"}
                    onClick={() =>
                      setOpen(expanded === "remove" ? null : { id: student.studentId, kind: "remove" })
                    }
                    className="btn-secondary"
                  >
                    <UserMinus aria-hidden className="size-4" />
                    빼기
                  </button>
                </div>
              )}
            </div>

            {pinDoneId === student.studentId && (
              <FormNotice>PIN을 바꿨습니다. 다음 입장부터 새 PIN을 씁니다.</FormNotice>
            )}

            {expanded === "pin" && (
              <PinForm
                classId={classId}
                student={student}
                onCancel={() => setOpen(null)}
                onDone={() => {
                  setOpen(null);
                  setPinDoneId(student.studentId);
                }}
              />
            )}
            {expanded === "remove" && (
              <RemoveConfirm
                classId={classId}
                student={student}
                onCancel={() => setOpen(null)}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** PIN 재설정 칸. 성공하면 닫혀서 입력한 PIN이 화면에 남지 않습니다. */
function PinForm({
  classId,
  student,
  onCancel,
  onDone,
}: {
  classId: string;
  student: RosterStudent;
  onCancel: () => void;
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState<ResetPinState, FormData>(
    async (prev, formData) => {
      const result = await resetPinAction(classId, student.studentId, prev, formData);
      if (result.done) onDone();
      return result;
    },
    {},
  );
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => inputRef.current?.focus(), [state]);

  const inputId = `pin-${student.studentId}`;
  const errorId = `${inputId}-error`;
  const errors = state.error ? [state.error] : undefined;

  return (
    <form action={formAction} className="flex flex-col gap-2 rounded-lg bg-secondary p-3 md:p-4">
      <label htmlFor={inputId} className="text-sm font-medium">
        {student.name} 새 PIN
      </label>
      <div className="flex flex-col gap-2 md:flex-row">
        <PinInput id={inputId} ref={inputRef} errorId={errorId} errors={errors} />
        <div className="flex gap-2">
          <button type="button" onClick={onCancel} className="btn-secondary flex-1 md:flex-none">
            취소
          </button>
          <button type="submit" disabled={pending} className="btn-primary flex-1 md:flex-none">
            {pending ? "바꾸는 중…" : "PIN 바꾸기"}
          </button>
        </div>
      </div>
      <FieldError id={errorId} messages={errors} />
    </form>
  );
}

function RemoveConfirm({
  classId,
  student,
  onCancel,
}: {
  classId: string;
  student: RosterStudent;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);

  return (
    <div
      ref={ref}
      tabIndex={-1}
      className="flex flex-col gap-3 rounded-lg bg-secondary p-3 outline-none md:flex-row md:items-center md:justify-between md:p-4"
    >
      <p className="text-sm">
        {student.name} 학생을 이 반에서 뺍니다. 제출·출석 기록은 그대로 남고, 이 반 QR로 입장할 수
        없게 됩니다.
      </p>
      <form
        action={removeStudentAction.bind(null, classId, student.studentId)}
        className="flex shrink-0 gap-2"
      >
        <button type="button" onClick={onCancel} className="btn-secondary flex-1 md:flex-none">
          취소
        </button>
        <SubmitButton className="btn-primary flex-1 md:flex-none" label="빼기" pendingLabel="빼는 중…" />
      </form>
    </div>
  );
}

/** 숫자 4자리 칸. 휴대폰에서는 숫자 자판이 뜹니다. 강사가 학생에게 듣고 바로 확인하도록 가리지 않습니다. */
function PinInput({
  id,
  ref,
  errorId,
  errors,
  helpId,
}: {
  id: string;
  ref?: React.Ref<HTMLInputElement>;
  errorId: string;
  errors?: string[];
  helpId?: string;
}) {
  return (
    <input
      ref={ref}
      id={id}
      name="pin"
      type="text"
      inputMode="numeric"
      autoComplete="off"
      required
      minLength={PIN_LENGTH}
      maxLength={PIN_LENGTH}
      pattern={`\\d{${PIN_LENGTH}}`}
      aria-invalid={errors ? true : undefined}
      aria-describedby={describedBy(errorId, !!errors, helpId)}
      className={`${inputClass} tracking-[0.3em] md:w-32`}
    />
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

/**
 * 학생 추가 카드: 새 학생(이름 + PIN)과, 있으면 다른 반 학생 불러오기.
 * 명단이 바뀌면 부모가 key를 바꿔 처음 상태(빈 칸)로 돌아옵니다.
 */
export function AddStudentCard({
  classId,
  candidates,
}: {
  classId: string;
  candidates: ImportCandidate[];
}) {
  return (
    <FormCard
      id="add-student"
      title="학생 추가"
      description="학생은 반 QR로 들어와 이름과 PIN으로 본인을 확인합니다. 같은 반에 같은 이름은 둘 수 없습니다."
    >
      <ResetOnLeave>
        <NewStudentForm classId={classId} />
        {candidates.length > 0 && (
          <div className="border-t pt-5">
            <EnrollForm classId={classId} candidates={candidates} />
          </div>
        )}
      </ResetOnLeave>
    </FormCard>
  );
}

function NewStudentForm({ classId }: { classId: string }) {
  const [state, formAction, pending] = useActionState<NewStudentState, FormData>(
    addNewStudentAction.bind(null, classId),
    { fieldErrors: {} },
  );
  const formRef = useRef<HTMLFormElement>(null);
  // 저장에 실패하면 첫 오류 칸으로 포커스를 옮깁니다.
  useEffect(() => {
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state]);

  const nameErrors = state.fieldErrors.name;
  const pinErrors = state.fieldErrors.pin;

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-4">
      <p className="text-sm font-medium">새 학생</p>
      <div className="flex flex-col gap-4 md:flex-row md:items-start">
        <div className="flex flex-1 flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="student-name" className="text-sm font-medium">
              이름
            </label>
            <span id="student-name-help" className="field-help">
              {STUDENT_NAME_MAX}자까지
            </span>
          </div>
          <input
            id="student-name"
            name="name"
            type="text"
            required
            maxLength={STUDENT_NAME_MAX}
            autoComplete="off"
            defaultValue={state.name}
            aria-invalid={nameErrors ? true : undefined}
            aria-describedby={describedBy("student-name-error", !!nameErrors, "student-name-help")}
            className={inputClass}
          />
          <FieldError id="student-name-error" messages={nameErrors} />
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="student-pin" className="text-sm font-medium">
              PIN
            </label>
            <span id="student-pin-help" className="field-help">
              숫자 {PIN_LENGTH}자리
            </span>
          </div>
          {/* 실패해도 PIN은 다시 채우지 않습니다. */}
          <PinInput
            id="student-pin"
            errorId="student-pin-error"
            errors={pinErrors}
            helpId="student-pin-help"
          />
          <FieldError id="student-pin-error" messages={pinErrors} />
        </div>
        <button type="submit" disabled={pending} className="btn-primary md:mt-[26px]">
          <UserPlus aria-hidden className="size-4" />
          {pending ? "등록 중…" : "등록"}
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

function EnrollForm({
  classId,
  candidates,
}: {
  classId: string;
  candidates: ImportCandidate[];
}) {
  const [state, formAction, pending] = useActionState<EnrollState, FormData>(
    enrollStudentAction.bind(null, classId),
    {},
  );
  const errors = state.error ? [state.error] : undefined;

  return (
    <form action={formAction} className="flex flex-col gap-1.5">
      <label htmlFor="enroll-student" className="text-sm font-medium">
        다른 반 학생 넣기
      </label>
      <p id="enroll-student-help" className="field-help">
        다른 반에 이미 있는 학생은 PIN을 그대로 씁니다.
      </p>
      <div className="flex flex-col gap-2 md:flex-row">
        <select
          id="enroll-student"
          name="studentId"
          required
          defaultValue=""
          aria-invalid={errors ? true : undefined}
          aria-describedby={describedBy("enroll-student-error", !!errors, "enroll-student-help")}
          className={`${inputClass} md:max-w-sm`}
        >
          <option value="" disabled>
            학생 선택
          </option>
          {candidates.map((c) => (
            <option key={c.studentId} value={c.studentId}>
              {c.classNames.length > 0 ? `${c.name} (${c.classNames.join(", ")})` : `${c.name} (반 없음)`}
            </option>
          ))}
        </select>
        <button type="submit" disabled={pending} className="btn-secondary">
          <UserPlus aria-hidden className="size-4" />
          {pending ? "넣는 중…" : "이 반에 넣기"}
        </button>
      </div>
      <FieldError id="enroll-student-error" messages={errors} />
    </form>
  );
}
