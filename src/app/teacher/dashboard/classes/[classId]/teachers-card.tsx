"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { UserMinus, UserPlus } from "lucide-react";
import type { ClassTeacher } from "@/lib/class-teachers";
import {
  describedBy,
  FieldError,
  FormCard,
  inputClass,
  ResetOnLeave,
} from "../class-form-fields";
import {
  assignTeacherAction,
  removeTeacherAction,
  type AssignTeacherState,
} from "./teacher-actions";

/**
 * 반 상세의 "담당 강사" 카드. 강사에게는 이름 목록만, 관리자에게는 해제 버튼과 추가 칸을 보여 줍니다.
 * assignable이 있으면 관리자 화면입니다(버튼을 숨겨도 서버 액션이 다시 관리자인지 확인합니다).
 */
export function TeachersCard({
  classId,
  teachers,
  assignable,
}: {
  classId: string;
  teachers: ClassTeacher[];
  assignable?: ClassTeacher[];
}) {
  const isAdmin = assignable !== undefined;

  return (
    <FormCard
      id="class-teachers"
      title="담당 강사"
      description="담당 강사는 이 반의 기록과 학생을 볼 수 있습니다."
      bodyClassName=""
    >
      {teachers.length === 0 ? (
        <p className="px-4 py-4 text-sm text-muted md:px-6">
          아직 담당 강사가 없습니다.
          {isAdmin && " 아래에서 강사를 추가하세요."}
        </p>
      ) : (
        <ul className="divide-y">
          {teachers.map((teacher) => (
            <li
              key={teacher.userId}
              className="flex min-h-15 items-center justify-between gap-4 px-4 py-2 md:px-6"
            >
              <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-sm font-medium">
                {teacher.name}
                {/* 정지된 강사는 담당으로 남아 있지만 로그인할 수 없습니다. 색만이 아니라 글자로 알립니다. */}
                {teacher.suspended && (
                  <span className="text-xs font-medium text-danger">
                    정지됨
                  </span>
                )}
              </span>
              {isAdmin && (
                <form
                  action={removeTeacherAction.bind(
                    null,
                    classId,
                    teacher.userId,
                  )}
                >
                  <RemoveButton name={teacher.name} />
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      {isAdmin && (
        <div className="border-t px-4 py-4 md:px-6">
          {/* 추가에 성공하면 목록이 바뀌므로 key가 바뀌어 선택 칸과 오류가 처음 상태로 돌아갑니다. */}
          <ResetOnLeave>
            <AssignTeacherForm
              key={teachers.map((t) => t.userId).join(",")}
              classId={classId}
              assignable={assignable}
            />
          </ResetOnLeave>
        </div>
      )}
    </FormCard>
  );
}

function RemoveButton({ name }: { name: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-label={`${name} 담당 해제`}
      className="btn-secondary"
    >
      <UserMinus aria-hidden className="size-4" />
      {pending ? "해제 중…" : "해제"}
    </button>
  );
}

function AssignTeacherForm({
  classId,
  assignable,
}: {
  classId: string;
  assignable: ClassTeacher[];
}) {
  const [state, formAction, pending] = useActionState<
    AssignTeacherState,
    FormData
  >(assignTeacherAction.bind(null, classId), {});

  if (assignable.length === 0) {
    return (
      <p className="field-help">
        추가할 수 있는 강사가 없습니다. 모든 강사가 이미 이 반을 맡고 있거나
        강사 계정이 없습니다.
      </p>
    );
  }

  const errors = state.error ? [state.error] : undefined;

  return (
    <form action={formAction} className="flex flex-col gap-1.5">
      <label htmlFor="assign-teacher" className="text-sm font-medium">
        강사 추가
      </label>
      <div className="flex flex-col gap-2 md:flex-row">
        <select
          id="assign-teacher"
          name="userId"
          required
          defaultValue=""
          aria-invalid={errors ? true : undefined}
          aria-describedby={describedBy("assign-teacher-error", !!errors)}
          className={`${inputClass} md:max-w-xs`}
        >
          <option value="" disabled>
            강사 선택
          </option>
          {assignable.map((teacher) => (
            <option key={teacher.userId} value={teacher.userId}>
              {teacher.name}
            </option>
          ))}
        </select>
        <button type="submit" disabled={pending} className="btn-secondary">
          <UserPlus aria-hidden className="size-4" />
          {pending ? "추가 중…" : "추가"}
        </button>
      </div>
      <FieldError id="assign-teacher-error" messages={errors} />
    </form>
  );
}
