"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/report-client-error";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    reportClientError(error, "boundary");
  }, [error]);

  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-lg font-semibold">문제가 발생했습니다</h1>
      <p className="text-sm text-muted">
        잠시 후 다시 시도해 주세요. 계속되면 관리자에게 알려 주세요.
      </p>
      <button type="button" onClick={() => retry()} className="btn-primary">
        다시 시도
      </button>
    </main>
  );
}
