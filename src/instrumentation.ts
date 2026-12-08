import type { Instrumentation } from "next";

/**
 * 서버가 시작할 때 한 번 예약 작업(pg-boss)을 시작합니다. 빌드 중에는 돌리지 않습니다.
 * 예약 작업이 시작되지 않아도 화면은 동작해야 하므로, 실패는 로그만 남기고 서버 시작을 막지 않습니다.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const [{ startJobs }, { logger }] = await Promise.all([import("./lib/jobs"), import("./lib/logger")]);
  startJobs().catch((err: unknown) => {
    logger.error({ err, source: "jobs" }, "예약 작업을 시작하지 못했습니다.");
  });
}

/**
 * 서버에서 잡힌 모든 에러(렌더링, Server Action, Route Handler, Proxy)를 로그로 남깁니다.
 * 스택이 원본 파일:줄로 나오려면 serverSourceMaps와 --enable-source-maps가 필요합니다.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { logger } = await import("./lib/logger");

  const digest =
    typeof err === "object" && err !== null && "digest" in err ? String(err.digest) : undefined;

  logger.error(
    {
      err,
      digest,
      source: "server",
      // 쿼리 문자열에 토큰이 들어갈 수 있어 경로만 남깁니다.
      path: request.path.split("?")[0],
      method: request.method,
      routePath: context.routePath,
      routeType: context.routeType,
    },
    "서버 요청 처리 중 에러",
  );
};
