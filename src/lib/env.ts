import "server-only";
import { z } from "zod";

/**
 * 서버 환경 변수. 값이 잘못되면 시작할 때 바로 실패합니다.
 * 기능이 추가될 때 여기에 항목을 늘립니다.
 */
const schema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  DATABASE_URL: z.string().url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.string().url(),
  // 첨부(학생 사진) 저장 폴더. 운영은 NAS(SMB) 마운트 경로를 컨테이너에 바인드한 곳(tech-stack.md).
  // 개발에서 비워 두면 프로젝트의 .data/attachments를 씁니다. 운영에서는 꼭 정해야 합니다.
  ATTACHMENT_DIR: z.string().min(1).optional(),
  // 연간 정리 배치가 지우기 전에 만드는 백업 Excel 폴더(2026-12-08 결정). 사진 폴더와 따로 둡니다.
  // 개발에서 비워 두면 프로젝트의 .data/backups를 씁니다. 운영에서는 꼭 정해야 합니다.
  BACKUP_DIR: z.string().min(1).optional(),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace"])
    .default("info"),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

export function env(): Env {
  if (!cached) {
    const parsed = schema.safeParse(process.env);
    if (!parsed.success) {
      const fields = parsed.error.issues
        .map((i) => i.path.join("."))
        .join(", ");
      throw new Error(`환경 변수 설정이 잘못되었습니다: ${fields}`);
    }
    cached = parsed.data;
  }
  return cached;
}
