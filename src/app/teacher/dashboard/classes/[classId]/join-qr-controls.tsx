"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Check, Copy, RefreshCw } from "lucide-react";
import { regenerateJoinTokenAction } from "./join-actions";

/** 입장 주소 복사. 복사되면 버튼 글자로 알립니다. */
export function CopyJoinUrl({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }}
      className="btn-secondary"
    >
      {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
      <span aria-live="polite">{copied ? "복사했습니다" : "주소 복사"}</span>
    </button>
  );
}

/** QR 새로 만들기(관리자). 반 보관과 같은 그 자리 펼침 확인입니다. */
export function RegenerateJoinQr({ classId }: { classId: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) ref.current?.focus();
  }, [open]);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-secondary">
        <RefreshCw aria-hidden className="size-4" />
        QR 새로 만들기
      </button>
    );
  }
  return (
    <div
      ref={ref}
      tabIndex={-1}
      className="flex w-full flex-col gap-3 rounded-lg bg-secondary p-3 outline-none md:p-4"
    >
      <p className="text-sm">
        예전 QR과 주소로는 더 이상 들어올 수 없습니다. 인쇄해 둔 QR이 있으면 새로 바꿔야 합니다.
        이미 입장한 학생은 그대로입니다.
      </p>
      <form
        action={async () => {
          await regenerateJoinTokenAction(classId);
          setOpen(false);
        }}
        className="flex gap-2 md:justify-end"
      >
        <button type="button" onClick={() => setOpen(false)} className="btn-secondary flex-1 md:flex-none">
          취소
        </button>
        <ConfirmButton />
      </form>
    </div>
  );
}

function ConfirmButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary flex-1 md:flex-none">
      {pending ? "만드는 중…" : "새로 만들기"}
    </button>
  );
}
