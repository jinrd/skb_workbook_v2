import { sql, type Kysely } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  // Better Auth 사용자(강사, 관리자), role: 'admin' = 원장,'user' = 강사
  await sql`
	CREATE TABLE "user" (
		"id"			text PRIMARY KEY DEFAULT gen_random_uuid()::text,
		"name"			text NOT NULL,
		"email"			text NOT NULL UNIQUE,
		"emailVerified"	boolean NOT NULL DEFAULT false,
		"image"			text,
		"username"		text UNIQUE,
		"role"			text NOT NULL DEFAULT 'user',
		"banned"		boolean NOT NULL DEFAULT false,
		"banReason"		text,
		"banExpires"	timestamptz,
		"createdAt"		timestamptz NOT NULL DEFAULT now(),
		"updatedAt"		timestamptz	NOT NULL DEFAULT now(),
		CONSTRAINT "user_role_check" CHECK ("role" IN ('admin', 'user'))
	)
	`.execute(db);

  // Better Auth 로그인 세션. 사용자를 지우면 그 사용자의 세션도 함께 지웁니다.
  await sql`
	CREATE TABLE "session" (
		"id"				text PRIMARY KEY DEFAULT gen_random_uuid()::text,
		"expiresAt"			timestamptz NOT NULL,
		"token"				text NOT NULL UNIQUE,
		"createdAt"			timestamptz NOT NULL DEFAULT now(),
		"updatedAt"			timestamptz NOT NULL DEFAULT now(),
		"ipAddress"			text,
		"userAgent"			text,
		"userId"			text NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
		"impersonatedBy"	text
	)
	`.execute(db);

  await sql`
  	CREATE INDEX "session_userId_idx" ON "session" ("userId")
	`.execute(db);

  // Better Auth 로그인 수단. 아이디·비밀번호 로그인은 providerId가 'credential'이고,
  // 비밀번호 해시(argon2)는 "password"에 저장합니다.
  await sql`
    CREATE TABLE "account" (
      "id"                    text PRIMARY KEY DEFAULT gen_random_uuid()::text,
      "accountId"             text NOT NULL,
      "providerId"            text NOT NULL,
      "userId"                text NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
      "accessToken"           text,
      "refreshToken"          text,
      "idToken"               text,
      "accessTokenExpiresAt"  timestamptz,
      "refreshTokenExpiresAt" timestamptz,
      "scope"                 text,
      "password"              text,
      "createdAt"             timestamptz NOT NULL DEFAULT now(),
      "updatedAt"             timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
  	CREATE INDEX "account_userId_idx" ON "account" ("userId")
	`.execute(db);

  // Better Auth 일회용 값(이메일 인증, 비밀번호 재설정 등). 지금은 쓰지 않지만 Better Auth가 요구합니다.
  await sql`
    CREATE TABLE "verification" (
      "id"         text PRIMARY KEY DEFAULT gen_random_uuid()::text,
      "identifier" text NOT NULL,
      "value"      text NOT NULL,
      "expiresAt"  timestamptz NOT NULL,
      "createdAt"  timestamptz NOT NULL DEFAULT now(),
      "updatedAt"  timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
  	CREATE INDEX "verification_identifier_idx" ON "verification" ("identifier")
	`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  // 만든 순서의 반대로 지웁니다. "user"를 참조하는 테이블을 먼저 지워야 합니다.
  await sql`DROP TABLE "verification"`.execute(db);
  await sql`DROP TABLE "account"`.execute(db);
  await sql`DROP TABLE "session"`.execute(db);
  await sql`DROP TABLE "user"`.execute(db);
}
