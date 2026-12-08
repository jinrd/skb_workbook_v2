"use client";

import { useEffect } from "react";
import { markUpdatesReadAction } from "./actions";

/** 목록이 화면에 나타나면 읽음으로 처리합니다. 렌더링 중에는 DB를 쓰지 않으려고 effect에서 부릅니다. */
export function MarkUpdatesRead({ hasUnread }: { hasUnread: boolean }) {
  useEffect(() => {
    if (hasUnread) void markUpdatesReadAction();
  }, [hasUnread]);
  return null;
}
