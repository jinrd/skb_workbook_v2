import { PostgresDialect } from "kysely";
import { defineConfig } from "kysely-ctl";
import { Pool } from "pg";

// kysely-ctl(마이그레이션) 설정. 로컬 DB에만 씁니다.
// 운영 DB 반영은 백업 후 사용자가 직접 실행합니다(.claude/rules/data-safety.md).
export default defineConfig({
  dialect: new PostgresDialect({
    pool: new Pool({ connectionString: process.env.DATABASE_URL }),
  }),
  migrations: {
    migrationFolder: "migrations",
  },
});
