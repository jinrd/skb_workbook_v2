"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CLASS_SETTING_LIMITS } from "@/lib/class-schemas";
import { createClassAction, type CreateClassState } from "./actions";
import {
  ClassInfoFields,
  FormFooter,
  ResetOnLeave,
  SettingFieldsets,
  useFieldErrors,
} from "../class-form-fields";

const initialState: CreateClassState = { values: {}, fieldErrors: {} };

function CreateClassFormInner() {
  const [state, formAction, pending] = useActionState(
    createClassAction,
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
      <ClassInfoFields
        defaults={{ name: values.name, description: values.description }}
        errorsOf={errorsOf}
      />

      <SettingFieldsets
        valueOf={(name) => values[name] ?? CLASS_SETTING_LIMITS[name].default}
        errorsOf={errorsOf}
      />

      <FormFooter>
        {/* 모바일은 위쪽 뒤로 링크가 취소 역할을 합니다. */}
        <Link
          href="/teacher/dashboard/classes"
          className="btn-secondary hidden md:inline-flex"
        >
          취소
        </Link>
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "만드는 중…" : "반 만들기"}
        </button>
      </FormFooter>
    </form>
  );
}

/** 화면을 떠나면(목록 버튼, 제출 성공 후 이동, 뒤로 가기) 폼을 처음부터 다시 만듭니다. */
export function CreateClassForm() {
  return (
    <ResetOnLeave>
      <CreateClassFormInner />
    </ResetOnLeave>
  );
}
