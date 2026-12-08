"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";

function toMessage(error: { status: number; code?: string }): string {
  if (error.status === 429)
    return "로그인 시도가 너무 많습니다. 잠시 후 다시 시도하세요.";
  if (error.code === "INVALID_USERNAME_OR_PASSWORD")
    return "아이디 또는 비밀번호가 올바르지 않습니다.";
  if (error.code === "BANNED_USER")
    return "사용이 중지된 계정입니다. 원장님께 문의하세요.";
  return "로그인하지 못했습니다. 잠시 후 다시 시도하세요.";
}

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(event.currentTarget);
    setError(null);
    setPending(true);

    try {
      const result = await authClient.signIn.username({
        username: String(form.get("username") ?? ""),
        password: String(form.get("password") ?? ""),
      });

      if (result.error) {
        setError(toMessage(result.error));
        return;
      }
      // cacheComponents에서는 떠난 화면이 지워지지 않고 숨겨져(Activity) 입력값이 남는다.
      // 로그아웃 후 이 화면에 다시 오면 비밀번호가 보이므로 이동 전에 비운다.
      formElement.reset();
      router.replace("/teacher/dashboard");
      router.refresh();
    } catch {
      setError("서버에 연결하지 못했습니다. 네트워크를 확인하세요.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger/5 p-3 text-sm text-danger"
        >
          {error}
        </p>
      )}

      <label className="flex flex-col gap-1.5 text-sm font-semibold text-secondary-foreground">
        아이디
        <input
          name="username"
          type="text"
          required
          autoComplete="username"
          autoCapitalize="none"
          className="min-h-11 rounded-lg border bg-card px-3 text-base font-normal text-foreground"
        />
      </label>

      <label className="flex flex-col gap-1.5 text-sm font-semibold text-secondary-foreground">
        비밀번호
        <input
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className="min-h-11 rounded-lg border bg-card px-3 text-base font-normal text-foreground"
        />
      </label>

      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? "로그인 중…" : "로그인"}
      </button>
    </form>
  );
}
