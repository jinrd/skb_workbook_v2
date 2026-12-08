import { z } from "zod";
import { logger } from "@/lib/logger";

const MAX_BODY_BYTES = 16 * 1024;

const schema = z.object({
  source: z.enum(["boundary", "global-boundary", "window", "unhandledrejection"]),
  message: z.string().max(1000),
  stack: z.string().max(8000).optional(),
  digest: z.string().max(200).optional(),
  path: z.string().max(500),
  userAgent: z.string().max(300).optional(),
});

/**
 * 브라우저 에러 수집. 로그인 전 화면(학생 QR 입장 등)의 에러도 받아야 해서 인증을 요구하지 않습니다.
 * 대신 크기와 형식을 엄격히 제한하고, 저장하지 않고 로그로만 남깁니다.
 * TODO: 운영 전 IP 기준 요청 수 제한을 추가합니다.
 */
export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    return new Response(null, { status: 413 });
  }

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400 });
  }

  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return new Response(null, { status: 400 });
  }

  logger.error({ ...parsed.data, source: `client:${parsed.data.source}` }, "브라우저 에러");
  return new Response(null, { status: 204 });
}
