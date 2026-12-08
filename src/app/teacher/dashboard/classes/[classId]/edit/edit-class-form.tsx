"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { ClassDetail } from "@/lib/classes";
import {
  ClassInfoFields,
  FormFooter,
  FormNotice,
  SettingFieldsets,
  useFieldErrors,
} from "../../class-form-fields";
import { updateClassAction, type UpdateClassState } from "./actions";

const initialState: UpdateClassState = { values: {}, fieldErrors: {} };

/** 반 정보와 설정을 한 번에 고칩니다. 처음에는 DB의 현재 값을 보여 줍니다. */
export function EditClassForm({ detail }: { detail: ClassDetail }) {
  const [state, formAction, pending] = useActionState(
    updateClassAction.bind(null, detail.id),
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
        defaults={{
          name: values.name ?? detail.name,
          description: values.description ?? detail.description ?? "",
        }}
        errorsOf={errorsOf}
      />

      <SettingFieldsets
        valueOf={(name) => values[name] ?? detail[name]}
        errorsOf={errorsOf}
      />

      {/* 주요 버튼은 저장 하나. 취소는 보조 모양으로 상세로 돌아갑니다. */}
      <FormFooter
        notice={state.message && <FormNotice>{state.message}</FormNotice>}
      >
        {/* 모바일은 위쪽 뒤로 링크가 취소 역할을 합니다. */}
        <Link
          href={`/teacher/dashboard/classes/${detail.id}`}
          className="btn-secondary hidden md:inline-flex"
        >
          취소
        </Link>
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "저장하는 중…" : "저장"}
        </button>
      </FormFooter>
    </form>
  );
}
