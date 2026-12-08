import { createAuthClient } from "better-auth/react";
import { usernameClient } from "better-auth/client/plugins";

/**
 * 브라우저에서 쓰는 Better Auth 클라이언트.
 * 로그인, 로그아웃을 /api/auth/* HTTP 요청으로 보내서, Better Auth의 로그인 시도 제한을 거치게 한다
 * baseURL 을 비우면 지금 페이지와 같은 주소로 요청한다.
 */
export const authClient = createAuthClient({
  plugins: [usernameClient()],
});
