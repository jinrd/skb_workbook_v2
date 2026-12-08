"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  UPDATE_BODY_MAX,
  UPDATE_TARGETS,
  UPDATE_TITLE_MAX,
  UPDATE_TYPES,
  UPDATE_VERSION_MAX,
} from "@/lib/update-schemas";
import {
  describedBy,
  FieldError,
  FormCard,
  FormFooter,
  inputClass,
  ResetOnLeave,
  useFieldErrors,
} from "../classes/class-form-fields";
import type { UpdateFormState } from "./actions";

export type UpdateFormDefaults = {
  title: string;
  body: string;
  changeType: string;
  version: string;
  appliedOn: string;
  targetPage: string;
};

function Field({
  id,
  label,
  help,
  errors,
  children,
}: {
  id: string;
  label: string;
  help?: string;
  errors?: string[];
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        {help && <span className="field-help text-right">{help}</span>}
      </div>
      {children}
      <FieldError id={`${id}-error`} messages={errors} />
    </div>
  );
}

function UpdateFormInner({
  action,
  defaults,
  submitLabel,
  pendingLabel,
}: {
  action: (prev: UpdateFormState, formData: FormData) => Promise<UpdateFormState>;
  defaults: UpdateFormDefaults;
  submitLabel: string;
  pendingLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, {
    values: {},
    fieldErrors: {},
  });
  const v = { ...defaults, ...state.values };
  const { formRef, onInput, errorsOf } = useFieldErrors(state.fieldErrors);

  const aria = (id: string, name: Parameters<typeof errorsOf>[0]) => ({
    "aria-invalid": errorsOf(name) ? (true as const) : undefined,
    "aria-describedby": describedBy(`${id}-error`, !!errorsOf(name)),
  });

  return (
    <form ref={formRef} action={formAction} onInput={onInput} className="flex flex-col gap-6">
      <FormCard id="update-info" title="글 내용" description="강사 모두가 볼 수 있습니다. 글은 지울 수 없고 고치기만 됩니다.">
        <Field id="update-title" label="제목" help={`${UPDATE_TITLE_MAX}자까지`} errors={errorsOf("title")}>
          <input id="update-title" name="title" required maxLength={UPDATE_TITLE_MAX} defaultValue={v.title} className={inputClass} {...aria("update-title", "title")} />
        </Field>
        <Field id="update-body" label="변경 내용" help={`${UPDATE_BODY_MAX}자까지, 줄바꿈 유지`} errors={errorsOf("body")}>
          <textarea id="update-body" name="body" required rows={8} maxLength={UPDATE_BODY_MAX} defaultValue={v.body} className={`${inputClass} py-2`} {...aria("update-body", "body")} />
        </Field>
      </FormCard>

      <FormCard id="update-meta" title="분류" description="유형과 적용일은 꼭 고르고, 버전과 대상 페이지는 비워 둘 수 있습니다.">
        <Field id="update-type" label="변경 유형" errors={errorsOf("changeType")}>
          <select id="update-type" name="changeType" required defaultValue={v.changeType} className={inputClass} {...aria("update-type", "changeType")}>
            <option value="" disabled>선택하세요</option>
            {Object.entries(UPDATE_TYPES).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        </Field>
        <Field id="update-applied" label="적용일" help="한국 시간 날짜" errors={errorsOf("appliedOn")}>
          <input id="update-applied" name="appliedOn" type="date" required defaultValue={v.appliedOn} className={inputClass} {...aria("update-applied", "appliedOn")} />
        </Field>
        <Field id="update-version" label="버전 (선택)" help={`${UPDATE_VERSION_MAX}자까지`} errors={errorsOf("version")}>
          <input id="update-version" name="version" maxLength={UPDATE_VERSION_MAX} autoComplete="off" defaultValue={v.version} className={inputClass} {...aria("update-version", "version")} />
        </Field>
        <Field id="update-target" label="대상 페이지 (선택)" errors={errorsOf("targetPage")}>
          <select id="update-target" name="targetPage" defaultValue={v.targetPage} className={inputClass} {...aria("update-target", "targetPage")}>
            <option value="">전체 서비스</option>
            {Object.entries(UPDATE_TARGETS).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        </Field>
      </FormCard>

      <FormFooter>
        <Link href="/teacher/dashboard/updates" className="btn-secondary hidden md:inline-flex">
          취소
        </Link>
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? pendingLabel : submitLabel}
        </button>
      </FormFooter>
    </form>
  );
}

/** 화면을 떠나면 폼을 처음부터 다시 만듭니다(ui.md). */
export function UpdateForm(props: React.ComponentProps<typeof UpdateFormInner>) {
  return (
    <ResetOnLeave>
      <UpdateFormInner {...props} />
    </ResetOnLeave>
  );
}
