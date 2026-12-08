import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getStaffSession } from "@/lib/authz";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "강사 로그인 | SKB 실습 기록",
};

export default function TeacherLoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center p-4 sm:p-6">
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>

      <div className="flex flex-col gap-6 rounded-xl border bg-card p-6 sm:p-8">
        <div className="flex flex-col gap-1 text-center">
          <h1 className="text-xl font-bold">강사 / 관리자 로그인</h1>
          <p className="text-sm text-muted">
            반 설정과 실습 기록을 관리합니다.
          </p>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}

/**
 * 이미 로그인했으면 /teacher/dashboard로 보냅니다.
 * 세션(쿠키) 읽기는 요청할 때만 할 수 있어서 Suspense 안에 둡니다.
 */
async function RedirectIfSignedIn() {
  if (await getStaffSession()) redirect("/teacher/dashboard");
  return null;
}
