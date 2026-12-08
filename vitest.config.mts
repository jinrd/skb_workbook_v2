import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // 테스트에서는 server-only 가드를 비활성화합니다.
      "server-only": fileURLToPath(new URL("./scripts/test/empty-module.ts", import.meta.url)),
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    // 날짜 로직이 실행 환경 시간대에 의존하지 않는지 확인하려고 일부러 KST가 아닌 시간대로 돌립니다.
    env: { TZ: "America/Los_Angeles" },
  },
});
