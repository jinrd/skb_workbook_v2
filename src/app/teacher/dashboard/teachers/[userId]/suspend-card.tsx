"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { UserCheck, UserX } from "lucide-react";
import { FormCard } from "../../classes/class-form-fields";
import { suspendTeacherAction, unsuspendTeacherAction } from "./actions";

/**
 * 상세 맨 아래의 정지 카드. 반 보관 카드와 같은 방식입니다(design-guide.md 5장):
 * 정지는 강사를 바로 로그아웃시키므로 이 자리에서 무엇이 달라지는지 펼쳐 보여 준 뒤 한 번 더 누르게 하고,
 * 되돌리는 동작(정지 풀기)은 바로 처리합니다.
 */
export function SuspendCard({
  userId,
  suspended,
}: {
  userId: string;
  suspended: boolean;
}) {
  if (suspended) {
    return (
      <FormCard
        id="teacher-suspend"
        title="정지 풀기"
        description="풀면 다시 로그인할 수 있고, 원래 담당 반을 그대로 봅니다."
      >
        <form
          action={unsuspendTeacherAction.bind(null, userId)}
          className="flex md:justify-end"
        >
          <SubmitButton
            className="btn-secondary w-full md:w-auto"
            icon={<UserCheck aria-hidden className="size-4" />}
            label="정지 풀기"
            pendingLabel="푸는 중…"
          />
        </form>
      </FormCard>
    );
  }

  return <SuspendConfirm userId={userId} />;
}

function SuspendConfirm({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const confirmRef = useRef<HTMLDivElement>(null);

  // 펼치면 설명으로 포커스를 옮겨 화면 읽기 프로그램도 바로 읽게 합니다.
  useEffect(() => {
    if (open) confirmRef.current?.focus();
  }, [open]);

  return (
    <FormCard
      id="teacher-suspend"
      title="계정 정지"
      description="그만둔 강사가 더 이상 로그인하지 못하게 합니다. 계정과 기록은 지우지 않습니다."
    >
      {open ? (
        <div
          ref={confirmRef}
          tabIndex={-1}
          className="flex flex-col gap-4 outline-none"
        >
          <div className="flex flex-col gap-1.5 text-sm">
            <p className="font-medium">이 강사를 정지하면</p>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-secondary-foreground">
              <li>지금 로그인한 기기에서 바로 로그아웃됩니다.</li>
              <li>다시 로그인할 수 없습니다.</li>
              <li>담당 반은 그대로 남지만, 새 반의 담당으로 지정할 수 없습니다.</li>
              <li>언제든 정지를 풀 수 있습니다.</li>
            </ul>
          </div>
          <form
            action={suspendTeacherAction.bind(null, userId)}
            className="flex flex-col gap-2 md:flex-row md:justify-end"
          >
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="btn-secondary"
            >
              취소
            </button>
            <SubmitButton
              className="btn-primary"
              icon={<UserX aria-hidden className="size-4" />}
              label="정지하기"
              pendingLabel="정지 중…"
            />
          </form>
        </div>
      ) : (
        <div className="flex md:justify-end">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-expanded={false}
            className="btn-secondary w-full md:w-auto"
          >
            <UserX aria-hidden className="size-4" />
            계정 정지
          </button>
        </div>
      )}
    </FormCard>
  );
}

function SubmitButton({
  className,
  icon,
  label,
  pendingLabel,
}: {
  className: string;
  icon: ReactNode;
  label: string;
  pendingLabel: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className}>
      {icon}
      {pending ? pendingLabel : label}
    </button>
  );
}
