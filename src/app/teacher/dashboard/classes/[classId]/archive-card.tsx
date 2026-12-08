"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Archive, ArchiveRestore } from "lucide-react";
import { FormCard } from "../class-form-fields";
import { archiveClassAction, unarchiveClassAction } from "./archive-actions";

/**
 * 반 상세 맨 아래의 보관 카드(관리자만). 자주 하는 일이 아니라 아래쪽에 둡니다.
 * 보관은 강사 화면과 학생 입장에 영향을 주므로, 브라우저 확인창 대신 이 자리에서
 * 무엇이 달라지는지 펼쳐 보여 준 뒤 한 번 더 누르게 합니다. 해제는 바로 처리합니다.
 */
export function ArchiveCard({
  classId,
  archived,
}: {
  classId: string;
  archived: boolean;
}) {
  if (archived) {
    return (
      <FormCard
        id="class-archive"
        title="보관 해제"
        description="해제하면 운영 중인 반 목록으로 돌아오고, 다시 고칠 수 있습니다."
      >
        <form
          action={unarchiveClassAction.bind(null, classId)}
          className="flex md:justify-end"
        >
          <SubmitButton
            className="btn-secondary w-full md:w-auto"
            icon={<ArchiveRestore aria-hidden className="size-4" />}
            label="보관 해제"
            pendingLabel="해제 중…"
          />
        </form>
      </FormCard>
    );
  }

  return <ArchiveConfirm classId={classId} />;
}

function ArchiveConfirm({ classId }: { classId: string }) {
  const [open, setOpen] = useState(false);
  const confirmRef = useRef<HTMLDivElement>(null);

  // 펼치면 설명으로 포커스를 옮겨 화면 읽기 프로그램도 바로 읽게 합니다.
  useEffect(() => {
    if (open) confirmRef.current?.focus();
  }, [open]);

  return (
    <FormCard
      id="class-archive"
      title="반 보관"
      description="수업이 끝난 반을 목록에서 내립니다. 기록과 출석은 지우지 않습니다."
    >
      {open ? (
        <div
          ref={confirmRef}
          tabIndex={-1}
          className="flex flex-col gap-4 outline-none"
        >
          <div className="flex flex-col gap-1.5 text-sm">
            <p className="font-medium">이 반을 보관하면</p>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-secondary-foreground">
              <li>반 목록의 &lsquo;보관됨&rsquo;으로 옮겨집니다.</li>
              <li>반 정보와 담당 강사를 고칠 수 없습니다.</li>
              <li>학생이 입장하거나 제출할 수 없습니다.</li>
              <li>기록과 출석은 그대로 남고, 언제든 해제할 수 있습니다.</li>
            </ul>
          </div>
          <form
            action={archiveClassAction.bind(null, classId)}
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
              icon={<Archive aria-hidden className="size-4" />}
              label="보관하기"
              pendingLabel="보관 중…"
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
            <Archive aria-hidden className="size-4" />반 보관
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
