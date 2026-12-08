"use client";

import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { CLASS_SETTING_LIMITS } from "@/lib/class-schemas";
import {
  SETTING_DISPLAY,
  SETTING_GROUPS,
  settingRangeText,
  type SettingName,
} from "./class-setting-display";

// 모양은 globals.css의 @layer components에 있습니다.
export const labelClass = "field-label";
export const inputClass = "field-input";

/**
 * 서버가 돌려준 칸 오류를 화면에서 다루는 방법 (ui-ux-pro-max 폼 지침).
 * - 저장에 실패하면 첫 오류 칸으로 포커스를 옮깁니다. 모바일에서 아래쪽 저장 버튼을 눌렀을 때
 *   위쪽 칸의 오류가 화면 밖에 있어 "아무 일도 없는 것처럼" 보이지 않게 합니다.
 * - 오류가 난 칸을 올바르게 고치면 그 칸의 오류를 바로 지웁니다. 다시 틀려도 저장 전에는
 *   새로 표시하지 않습니다(입력 중에 먼저 꾸짖지 않음).
 * 검증 자체는 서버(Zod)가 하고, 여기서는 브라우저 제약(required, min, max, maxLength)으로
 * "고쳐졌는지"만 봅니다.
 */
export function useFieldErrors<F extends string>(
  fieldErrors: Partial<Record<F, string[]>>,
) {
  const formRef = useRef<HTMLFormElement>(null);
  // 어떤 오류 묶음에 대해 지운 칸인지 함께 기억합니다. 새 저장 결과가 오면 저절로 비워집니다.
  const [cleared, setCleared] = useState({
    source: fieldErrors,
    names: new Set<string>(),
  });
  const clearedNames =
    cleared.source === fieldErrors ? cleared.names : new Set<string>();

  useEffect(() => {
    formRef.current
      ?.querySelector<HTMLElement>('[aria-invalid="true"]')
      ?.focus();
  }, [fieldErrors]);

  function onInput(event: FormEvent<HTMLFormElement>) {
    const target = event.target as HTMLInputElement | HTMLTextAreaElement;
    const name = target.name;
    if (!name || !(name in fieldErrors) || clearedNames.has(name)) return;
    if (target.checkValidity()) {
      setCleared({
        source: fieldErrors,
        names: new Set(clearedNames).add(name),
      });
    }
  }

  function errorsOf(name: F): string[] | undefined {
    return clearedNames.has(name) ? undefined : fieldErrors[name];
  }

  return { formRef, onInput, errorsOf };
}

/** aria-describedby 값을 만듭니다. 오류가 있으면 오류를 먼저 읽게 합니다. */
export function describedBy(
  errorId: string,
  hasError: boolean,
  helpId?: string,
): string | undefined {
  const ids = [hasError ? errorId : undefined, helpId].filter(Boolean);
  return ids.length ? ids.join(" ") : undefined;
}

export function FieldError({
  id,
  messages,
}: {
  id: string;
  messages?: string[];
}) {
  if (!messages?.length) return null;
  return (
    <p id={id} className="field-error">
      {messages[0]}
    </p>
  );
}

/**
 * 폼 묶음 카드. 제목 줄 아래에 칸을 둡니다.
 * 카드 하나가 묶음 하나라 칸의 오른쪽 끝이 카드 끝으로 가지런히 맞습니다.
 * role="group" + aria-labelledby로 화면 읽기 프로그램에도 묶음 이름을 알립니다.
 */
export function FormCard({
  id,
  title,
  description,
  children,
  bodyClassName = "flex flex-col gap-5 p-4 md:p-6",
}: {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
  bodyClassName?: string;
}) {
  const titleId = `${id}-title`;
  return (
    <section role="group" aria-labelledby={titleId} className="panel">
      <div className="flex flex-col gap-0.5 border-b px-4 py-3 md:px-6">
        <h2 id={titleId} className="text-base font-semibold">
          {title}
        </h2>
        {description && <p className="text-sm text-muted">{description}</p>}
      </div>
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

/**
 * 설정 한 줄: 왼쪽에 라벨·설명(·오류), 오른쪽에 숫자 칸과 단위.
 * 숫자 칸이 좁아 모바일에서도 한 줄에 들어갑니다. 단위 자리 너비를 고정해 칸들이 세로로 맞습니다.
 */
export function SettingRow({
  name,
  defaultValue,
  errors,
}: {
  name: SettingName;
  defaultValue: string | number;
  errors?: string[];
}) {
  const limit = CLASS_SETTING_LIMITS[name];
  const display = SETTING_DISPLAY[name];
  const inputId = `class-${name}`;
  const helpId = `${name}-help`;
  const errorId = `${name}-error`;

  return (
    <div className="flex items-start justify-between gap-4 px-4 py-4 md:px-6">
      <div className="flex min-w-0 flex-col gap-0.5 pt-1">
        <label htmlFor={inputId} className="text-sm font-medium">
          {display.label}
        </label>
        <p id={helpId} className="field-help">
          {display.help} · {settingRangeText(name)}
        </p>
        <FieldError id={errorId} messages={errors} />
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <input
          id={inputId}
          name={name}
          type="number"
          inputMode="numeric"
          required
          min={limit.min}
          max={limit.max}
          step={1}
          defaultValue={defaultValue}
          aria-invalid={errors ? true : undefined}
          aria-describedby={describedBy(errorId, !!errors, helpId)}
          className={`${inputClass} field-number text-right`}
        />
        {/* 단위는 설명의 범위 문구("0~120분")에도 있어 화면 읽기 프로그램에서는 생략합니다. */}
        <span aria-hidden className="w-7 text-sm text-muted">
          {display.unit}
        </span>
      </div>
    </div>
  );
}

/** 설정 칸을 "제출 시간"·"사진" 카드로 그립니다. 반 만들기와 반 수정이 함께 씁니다. */
export function SettingFieldsets({
  valueOf,
  errorsOf,
}: {
  valueOf: (name: SettingName) => string | number;
  errorsOf: (name: SettingName) => string[] | undefined;
}) {
  return (
    <>
      {SETTING_GROUPS.map((group) => (
        <FormCard
          key={group.id}
          id={group.id}
          title={group.title}
          description={group.description}
          bodyClassName="divide-y"
        >
          {group.names.map((name) => (
            <SettingRow
              key={name}
              name={name}
              defaultValue={valueOf(name)}
              errors={errorsOf(name)}
            />
          ))}
        </FormCard>
      ))}
    </>
  );
}

/**
 * 반 이름·설명 칸. 반 만들기와 반 수정이 함께 씁니다.
 * 대부분 칸이 필수라 필수 표시(*) 대신 선택 칸에만 "(선택)"을 붙입니다.
 */
export function ClassInfoFields({
  defaults,
  errorsOf,
}: {
  defaults: { name?: string; description?: string };
  errorsOf: (name: "name" | "description") => string[] | undefined;
}) {
  const nameErrors = errorsOf("name");
  const descriptionErrors = errorsOf("description");

  return (
    <FormCard id="class-info" title="기본 정보">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor="class-name" className="text-sm font-medium">
            반 이름
          </label>
          <span id="name-help" className="field-help">
            50자까지
          </span>
        </div>
        <input
          id="class-name"
          name="name"
          type="text"
          required
          maxLength={50}
          autoComplete="off"
          defaultValue={defaults.name}
          aria-invalid={nameErrors ? true : undefined}
          aria-describedby={describedBy("name-error", !!nameErrors, "name-help")}
          className={inputClass}
        />
        <FieldError id="name-error" messages={nameErrors} />
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor="class-description" className="text-sm font-medium">
            설명 <span className="font-normal text-muted">(선택)</span>
          </label>
          <span id="description-help" className="field-help">
            200자까지
          </span>
        </div>
        <textarea
          id="class-description"
          name="description"
          rows={3}
          maxLength={200}
          defaultValue={defaults.description}
          aria-invalid={descriptionErrors ? true : undefined}
          aria-describedby={describedBy(
            "description-error",
            !!descriptionErrors,
            "description-help",
          )}
          className={`${inputClass} py-2`}
        />
        <FieldError id="description-error" messages={descriptionErrors} />
      </div>
    </FormCard>
  );
}

/**
 * 폼 아래 버튼 줄. 모바일에서는 하단 탭 바로 위에 붙어 있어 스크롤하지 않아도 저장할 수 있고,
 * PC에서는 폼 끝 오른쪽에 [취소][저장] 순서로 둡니다. notice는 버튼 바로 위에 보이는 안내입니다.
 */
export function FormFooter({
  notice,
  children,
}: {
  notice?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="sticky bottom-14 z-[5] -mx-4 flex flex-col gap-3 border-t bg-background px-4 py-3 md:static md:mx-0 md:border-t-0 md:bg-transparent md:px-0 md:py-0">
      {notice}
      <div className="flex flex-col gap-2 md:flex-row md:justify-end">
        {children}
      </div>
    </div>
  );
}

/** 저장하지 않았지만 오류도 아닌 안내(예: 바뀐 내용 없음). 빨간색을 쓰지 않습니다. */
export function FormNotice({ children }: { children: ReactNode }) {
  return (
    <p
      role="status"
      className="rounded-lg bg-secondary px-3 py-2 text-sm text-secondary-foreground"
    >
      {children}
    </p>
  );
}

/**
 * 화면을 떠나면 안쪽을 처음부터 다시 만듭니다. 입력값, 오류 문구, 숨은 칸이 남지 않습니다.
 * (node_modules/next/dist/docs/01-app/02-guides/preserving-ui-state.md)
 */
export function ResetOnLeave({ children }: { children: ReactNode }) {
  const [key, setKey] = useState(0);
  useLayoutEffect(() => {
    return () => setKey((k) => k + 1);
  }, []);
  return <Fragment key={key}>{children}</Fragment>;
}
