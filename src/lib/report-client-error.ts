/**
 * 브라우저에서 난 에러를 서버 로그로 보냅니다(/api/client-errors).
 * 보고 자체가 실패해도 화면 동작에는 영향을 주지 않습니다.
 */
export type ClientErrorSource = "boundary" | "global-boundary" | "window" | "unhandledrejection";

export function reportClientError(error: unknown, source: ClientErrorSource): void {
  try {
    const e = error instanceof Error ? error : undefined;
    const body = JSON.stringify({
      source,
      message: (e?.message ?? String(error)).slice(0, 1000),
      stack: e?.stack?.slice(0, 8000),
      digest:
        typeof error === "object" && error !== null && "digest" in error
          ? String((error as { digest: unknown }).digest)
          : undefined,
      path: window.location.pathname,
      userAgent: navigator.userAgent.slice(0, 300),
    });
    void fetch("/api/client-errors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // 보고 실패는 무시합니다.
  }
}
