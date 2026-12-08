"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  PASSWORD_MAX,
  PASSWORD_MIN,
  STAFF_NAME_MAX,
  USERNAME_MAX,
  USERNAME_MIN,
} from "@/lib/staff-schemas";
import {
  FormCard,
  FormFooter,
  ResetOnLeave,
  useFieldErrors,
} from "../../classes/class-form-fields";
import { TextField } from "../staff-form-fields";
import { createTeacherAction, type CreateTeacherState } from "./actions";

const initialState: CreateTeacherState = { values: {}, fieldErrors: {} };

function CreateTeacherFormInner() {
  const [state, formAction, pending] = useActionState(
    createTeacherAction,
    initialState,
  );
  const { values } = state;
  const { formRef, onInput, errorsOf } = useFieldErrors(state.fieldErrors);

  return (
    <form
      ref={formRef}
      action={formAction}
      onInput={onInput}
      className="flex flex-col gap-6"
    >
      <FormCard
        id="teacher-info"
        title="계정 정보"
        description="강사는 이 아이디와 비밀번호로 로그인합니다. 아이디는 나중에 바꿀 수 없습니다."
      >
        <TextField
          id="teacher-name"
          name="name"
          label="이름"
          help={`${STAFF_NAME_MAX}자까지`}
          maxLength={STAFF_NAME_MAX}
          defaultValue={values.name}
          errors={errorsOf("name")}
        />
        <TextField
          id="teacher-username"
          name="username"
          label="아이디"
          help={`${USERNAME_MIN}~${USERNAME_MAX}자, 영문·숫자·_ .`}
          minLength={USERNAME_MIN}
          maxLength={USERNAME_MAX}
          autoComplete="off"
          defaultValue={values.username}
          errors={errorsOf("username")}
        />
        {/* 저장에 실패해도 비밀번호는 다시 채우지 않습니다(서버가 돌려보내지 않음). */}
        <TextField
          id="teacher-password"
          name="password"
          type="password"
          label="처음 비밀번호"
          help={`${PASSWORD_MIN}자 이상`}
          minLength={PASSWORD_MIN}
          maxLength={PASSWORD_MAX}
          autoComplete="new-password"
          errors={errorsOf("password")}
        />
      </FormCard>

      <FormFooter>
        {/* 모바일은 위쪽 뒤로 링크가 취소 역할을 합니다. */}
        <Link
          href="/teacher/dashboard/teachers"
          className="btn-secondary hidden md:inline-flex"
        >
          취소
        </Link>
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "만드는 중…" : "강사 추가"}
        </button>
      </FormFooter>
    </form>
  );
}

/** 화면을 떠나면 폼을 처음부터 다시 만듭니다. 비밀번호 칸이 남지 않게 합니다(ui.md). */
export function CreateTeacherForm() {
  return (
    <ResetOnLeave>
      <CreateTeacherFormInner />
    </ResetOnLeave>
  );
}
