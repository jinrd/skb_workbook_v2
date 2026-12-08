"use client";

import { authClient } from "@/lib/auth-client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function SignOutButton({ variant = "secondary" }: { variant?: "secondary" | "text" }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function handleClick() {
    setPending(true);

    try {
      await authClient.signOut();
    } finally {
      // 이 버튼은 이동 후에도 숨겨진 채 상태가 남는다(Activity).
      // 되돌리지 않으면 다시 로그인했을 때 "로그아웃 중..."으로 멈춰 보인다.
      setPending(false);
      router.replace("/teacher/login");
      router.refresh();
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={pending}
      className={
        variant === "text"
          ? "inline-flex min-h-11 items-center px-2 text-sm font-medium text-muted transition-colors hover:text-foreground disabled:opacity-50"
          : "btn-secondary"
      }
    >
      {pending ? "로그아웃 중..." : "로그아웃"}
    </button>
  );
}
