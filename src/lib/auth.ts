import "server-only";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { admin, username } from "better-auth/plugins";
import { db } from "./db";
import { env } from "./env";
import { hashPassword, verifyPassword } from "./password";

function createAuth() {
  return betterAuth({
    secret: env().BETTER_AUTH_SECRET,
    baseURL: env().BETTER_AUTH_URL,
    // 앱과 같은 Kysely 인스턴스(같은 pg Pool)를 씁니다.
    // transaction: user와 account INSERT처럼 여러 쿼리를 한 트랜잭션으로 묶습니다.
    database: { db: db(), type: "postgres", transaction: true },
    // id는 DB의 gen_random_uuid()가 만듭니다(마이그레이션의 DEFAULT).
    advanced: { database: { generateId: "uuid" } },
    emailAndPassword: {
      enabled: true,
      // 강사 계정은 관리자만 만듭니다. 공개 가입 API를 막습니다.
      disableSignUp: true,
      password: { hash: hashPassword, verify: verifyPassword },
    },
    plugins: [
      username({ displayUsername: false }),
      // 'admin' = 원장, 'user' = 강사 (user_role_check와 같은 값)
      admin({ defaultRole: "user", adminRoles: ["admin"] }),
      // 반드시 마지막. Server Action에서 로그인할 때 쿠키를 응답에 넣어 줍니다.
      nextCookies(),
    ],
  });
}
export type Auth = ReturnType<typeof createAuth>;

let cached: Auth | undefined;

/** 처음 부를 때 만들어 재사용합니다. env()·db()와 같은 방식입니다. */
export function auth(): Auth {
  cached ??= createAuth();
  return cached;
}
