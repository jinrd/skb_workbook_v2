"use client";

import { useActionState, useEffect, useRef } from "react";
import { LogIn } from "lucide-react";
import { PIN_LENGTH, STUDENT_NAME_MAX } from "@/lib/student-schemas";
import { describedBy, ResetOnLeave } from "@/app/teacher/dashboard/classes/class-form-fields";
import { enterAction, type EnterState } from "./actions";

/**
 * 이름 + PIN. 학생은 휴대폰으로 엽니다: 칸은 16px 이상, PIN은 숫자 자판.
 * 실패하면 이름은 남기고 PIN은 비웁니다. 입장해 화면을 떠나면 칸을 모두 비웁니다(ui.md).
 */
export function EnterForm({ joinToken }: { joinToken: string }) {
  return (
    <ResetOnLeave>
      <Form joinToken={joinToken} />
    </ResetOnLeave>
  );
}

function Form({ joinToken }: { joinToken: string }) {
  const [state, formAction, pending] = useActionState<EnterState, FormData>(
    enterAction.bind(null, joinToken),
    {},
  );
  const pinRef = useRef<HTMLInputElement>(null);
  // 실패하면 PIN 칸으로 포커스를 옮겨 바로 다시 입력하게 합니다.
  useEffect(() => {
    if (state.error) pinRef.current?.focus();
  }, [state]);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <label className="field-label">
        이름
        <input
          name="name"
          type="text"
          required
          maxLength={STUDENT_NAME_MAX}
          autoComplete="name"
          defaultValue={state.name}
          aria-describedby={describedBy("enter-error", !!state.error)}
          className="field-input"
        />
      </label>
      <label className="field-label">
        PIN
        <input
          ref={pinRef}
          name="pin"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          required
          minLength={PIN_LENGTH}
          maxLength={PIN_LENGTH}
          pattern={`\\d{${PIN_LENGTH}}`}
          aria-invalid={state.error ? true : undefined}
          aria-describedby={describedBy("enter-error", !!state.error)}
          className="field-input tracking-[0.3em]"
        />
        <span className="field-help">숫자 {PIN_LENGTH}자리. 모르면 강사에게 물어보세요.</span>
      </label>
      {state.error && (
        <p id="enter-error" role="alert" className="field-error">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn-primary">
        <LogIn aria-hidden className="size-4" />
        {pending ? "확인 중…" : "입장"}
      </button>
    </form>
  );
}
