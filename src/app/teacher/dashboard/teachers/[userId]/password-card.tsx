"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { KeyRound } from "lucide-react";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/lib/staff-schemas";
import { FormCard, FormNotice } from "../../classes/class-form-fields";
import { TextField } from "../staff-form-fields";
import { resetPasswordAction, type ResetPasswordState } from "./actions";

/**
 * 비밀번호 재설정 카드. 강사가 비밀번호를 잊었을 때 원장이 새 비밀번호를 정해 알려 줍니다.
 * 버튼을 누르면 이 자리에서 칸이 펼쳐지고, 바꾸면 칸을 닫아 입력한 비밀번호가 화면에 남지 않게 합니다.
 */
export function PasswordCard({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<
    ResetPasswordState,
    FormData
  >(async (prev, formData) => {
    const result = await resetPasswordAction(userId, prev, formData);
    // 성공하면 칸을 닫습니다. 폼이 사라지므로 비밀번호 칸도 함께 비워집니다.
    if (result.done) setOpen(false);
    return result;
  }, {});
  const formRef = useRef<HTMLFormElement>(null);

  // 펼치면 비밀번호 칸으로, 오류가 나면 다시 그 칸으로 포커스를 옮깁니다.
  useEffect(() => {
    if (open) formRef.current?.querySelector("input")?.focus();
  }, [open, state]);

  return (
    <FormCard
      id="teacher-password"
      title="비밀번호 재설정"
      description="새 비밀번호를 정해 강사에게 알려 줍니다. 바꾸면 그 강사의 로그인이 모두 끊깁니다."
    >
      {open ? (
        <form
          ref={formRef}
          action={formAction}
          className="flex flex-col gap-4"
        >
          <TextField
            id="new-password"
            name="password"
            type="password"
            label="새 비밀번호"
            help={`${PASSWORD_MIN}자 이상`}
            minLength={PASSWORD_MIN}
            maxLength={PASSWORD_MAX}
            autoComplete="new-password"
            errors={state.error ? [state.error] : undefined}
          />
          <div className="flex flex-col gap-2 md:flex-row md:justify-end">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="btn-secondary"
            >
              취소
            </button>
            <button type="submit" disabled={pending} className="btn-primary">
              {pending ? "바꾸는 중…" : "비밀번호 바꾸기"}
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-col gap-3">
          {state.done && (
            <FormNotice>
              비밀번호를 바꿨습니다. 새 비밀번호를 강사에게 알려 주세요.
            </FormNotice>
          )}
          <div className="flex md:justify-end">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-expanded={false}
              className="btn-secondary w-full md:w-auto"
            >
              <KeyRound aria-hidden className="size-4" />
              비밀번호 재설정
            </button>
          </div>
        </div>
      )}
    </FormCard>
  );
}
