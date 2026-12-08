import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";

/**
 * Better Auth 엔드포인트(/api/auth/*).
 * 로그인·로그아웃·세션 조회는 로그인 전에도 불려야 하므로 공통 권한 확인을 거치지 않습니다.
 * 권한이 필요한 엔드포인트(admin 플러그인의 계정 관리 등)는 Better Auth가 세션과 역할을 직접 확인합니다.
 */
export const { GET, POST } = toNextJsHandler((request) =>
  auth().handler(request),
);
