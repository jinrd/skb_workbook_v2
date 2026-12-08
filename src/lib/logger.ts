import "server-only";
import { inspect } from "node:util";
import pino from "pino";
import { formatKstIso } from "./time";

/**
 * 앱 공통 로거. JSON 한 줄을 stdout으로 씁니다(Docker → Dozzle에서 실시간 확인).
 * 개발 중 읽기 쉽게 보려면 `pnpm dev | pnpm exec pino-pretty`.
 *
 * 민감정보(PIN, 비밀번호, 토큰, 쿠키, 인증 헤더)는 redact로 가립니다.
 * 학생 이름 같은 개인정보는 로그에 넣지 말고 ID만 남깁니다.
 */
export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  base: { app: "skb_workbook_v2" },
  timestamp: () => `,"time":"${new Date().toISOString()}","kst":"${formatKstIso(new Date())}"`,
  redact: {
    paths: [
      "pin",
      "*.pin",
      "password",
      "*.password",
      "token",
      "*.token",
      "headers.cookie",
      "headers.authorization",
      "*.headers.cookie",
      "*.headers.authorization",
      'headers["set-cookie"]',
    ],
    censor: "[Redacted]",
  },
  serializers: { err: serializeError },
});

/**
 * Next.js는 `error.stack`을 소스맵 없이 두고, util.inspect를 거칠 때만 원본 위치로 바꿉니다.
 * 그래서 스택은 inspect 결과를 써서 원본 파일:줄이 로그에 남게 합니다.
 */
function serializeError(err: unknown) {
  const base = pino.stdSerializers.err(err as Error);
  if (err instanceof Error) {
    try {
      base.stack = inspect(err, { colors: false, depth: 3 });
    } catch {
      // inspect가 실패하면 원래 스택을 그대로 둡니다.
    }
  }
  return base;
}
