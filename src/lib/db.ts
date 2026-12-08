import "server-only";
import { Kysely, PostgresDialect } from "kysely";
import { Pool } from "pg";
import { env } from "./env";
import type { DB } from "./db-types";

/**
 * Kysely 인스턴스. Better Auth도 같은 Pool을 공유합니다.
 * 개발 중 HMR로 연결이 늘지 않도록 globalThis에 한 번만 만듭니다.
 */
const globalForDb = globalThis as unknown as { pgPool?: Pool; db?: Kysely<DB> };

export function pool(): Pool {
  if (!globalForDb.pgPool) {
    globalForDb.pgPool = new Pool({ connectionString: env().DATABASE_URL, max: 10 });
  }
  return globalForDb.pgPool;
}

export function db(): Kysely<DB> {
  if (!globalForDb.db) {
    globalForDb.db = new Kysely<DB>({ dialect: new PostgresDialect({ pool: pool() }) });
  }
  return globalForDb.db;
}
