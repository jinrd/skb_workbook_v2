"use client";

import {
  describedBy,
  FieldError,
  inputClass,
} from "../classes/class-form-fields";

/**
 * 라벨 위·입력 아래의 글 칸 하나. 길이 안내는 라벨 줄 오른쪽에 둡니다(design-guide.md 폼 원칙).
 * 강사 추가와 비밀번호 재설정이 함께 씁니다.
 */
export function TextField({
  id,
  name,
  label,
  help,
  type = "text",
  autoComplete = "off",
  minLength,
  maxLength,
  defaultValue,
  errors,
}: {
  id: string;
  name: string;
  label: string;
  help?: string;
  type?: "text" | "password";
  autoComplete?: string;
  minLength?: number;
  maxLength?: number;
  defaultValue?: string;
  errors?: string[];
}) {
  const helpId = help ? `${id}-help` : undefined;
  const errorId = `${id}-error`;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        {help && (
          <span id={helpId} className="field-help text-right">
            {help}
          </span>
        )}
      </div>
      <input
        id={id}
        name={name}
        type={type}
        required
        minLength={minLength}
        maxLength={maxLength}
        autoComplete={autoComplete}
        autoCapitalize="off"
        spellCheck={false}
        defaultValue={defaultValue}
        aria-invalid={errors ? true : undefined}
        aria-describedby={describedBy(errorId, !!errors, helpId)}
        className={inputClass}
      />
      <FieldError id={errorId} messages={errors} />
    </div>
  );
}
