"use client";

import { LogOut } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ResetOnLeave } from "@/app/teacher/dashboard/classes/class-form-fields";

/**
 * 카드 머리: 반 이름 줄 오른쪽 끝의 글자 링크형 [퇴실]과, 누르면 머리 아래에 펼치는 확인(취소·퇴실하기).
 * 퇴실은 수업이 끝날 때 한 번 하는 일이라 눈에 덜 띄는 모양으로 항상 같은 자리(맨 위)에 둡니다.
 * 실수로 눌러도 한 번 더 묻습니다(design-guide.md 5장 펼침 확인).
 * 퇴실은 서버 액션(exitAction)이 하고, 권한·세션 확인은 그대로 서버에 있습니다.
 * 화면을 떠나면 펼침을 닫습니다(ResetOnLeave, ui.md).
 */
export function ExitControl(props: {
  action: () => Promise<void>;
  /** 반 이름 */
  classLabel: string;
  /** 제출 마감 시각 "HH:mm" */
  expiresAtLabel: string;
  /** 반 이름 아래에 올 제목 */
  children: ReactNode;
}) {
  return (
    <ResetOnLeave>
      <Control {...props} />
    </ResetOnLeave>
  );
}

function Control({
  action,
  classLabel,
  expiresAtLabel,
  children,
}: {
  action: () => Promise<void>;
  classLabel: string;
  expiresAtLabel: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 text-sm text-muted">{classLabel}</p>
          {/* 눈에 띄는 높이는 줄(20px)만 쓰고, 터치 영역은 44px로 위아래·오른쪽으로 빼 둡니다. */}
          <button
            type="button"
            aria-expanded={open}
            aria-controls="exit-confirm"
            onClick={() => setOpen((v) => !v)}
            className="-mt-3 -mr-3 -mb-3 inline-flex min-h-11 shrink-0 items-center gap-1 px-3 text-sm font-medium text-muted transition-colors hover:text-foreground aria-expanded:text-foreground"
          >
            <LogOut aria-hidden className="size-4" />
            퇴실
          </button>
        </div>
        {children}
      </div>
      {open && (
        <form action={action} id="exit-confirm" className="flex flex-col gap-3 rounded-lg bg-secondary p-3">
          <p className="text-sm">
            퇴실하면 이번 수업에 더 제출할 수 없습니다. 누르지 않으면 제출 마감({expiresAtLabel})에 자동으로
            퇴실합니다.
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setOpen(false)} className="btn-secondary flex-1">
              취소
            </button>
            <button type="submit" className="btn-primary flex-1">
              퇴실하기
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
