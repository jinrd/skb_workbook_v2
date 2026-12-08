import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "./env";

/**
 * 연간 정리 배치의 백업 Excel 폴더(BACKUP_DIR, 2026-12-08 결정). 사진 폴더(ATTACHMENT_DIR)와 따로 둡니다.
 * 웹으로 내려주지 않습니다. 운영 PC나 NAS에서 직접 엽니다.
 * fs 호출에 turbopackIgnore를 붙이는 이유는 attachment-store.ts와 같습니다.
 */

export function backupRoot(): string {
  const configured = env().BACKUP_DIR;
  if (configured) return path.resolve(configured);
  if (env().NODE_ENV === "production") {
    throw new Error("BACKUP_DIR가 설정되지 않았습니다. 운영에서는 백업 폴더를 지정하세요.");
  }
  return path.resolve(process.cwd(), ".data", "backups");
}

/**
 * 백업 파일을 씁니다. 같은 이름이 있으면 덮어쓰지 않고 다른 이름(fallbackName)으로 씁니다.
 * 임시 파일에 다 쓴 뒤 rename합니다(반쯤 쓴 파일이 최종 이름으로 남지 않음). 하드 링크는 SMB(NAS)에서
 * 안 될 수 있어 쓰지 않습니다. 배치는 한 번에 하나만 돌아 이름 확인과 rename 사이의 경쟁은 없습니다.
 * 실제로 쓴 파일 이름을 돌려줍니다.
 */
export async function writeBackupFile(name: string, fallbackName: string, bytes: Uint8Array): Promise<string> {
  const root = backupRoot();
  await mkdir(/*turbopackIgnore: true*/ root, { recursive: true });
  let target: string | undefined;
  for (const candidate of [name, fallbackName]) {
    if (!(await exists(path.join(/*turbopackIgnore: true*/ root, candidate)))) {
      target = candidate;
      break;
    }
  }
  if (!target) throw new Error("백업 파일 이름이 이미 있습니다.");

  const temp = path.join(/*turbopackIgnore: true*/ root, `.${randomUUID()}.tmp`);
  try {
    await writeFile(/*turbopackIgnore: true*/ temp, bytes, { flag: "wx" });
    await rename(/*turbopackIgnore: true*/ temp, path.join(/*turbopackIgnore: true*/ root, target));
  } catch (error) {
    await rm(/*turbopackIgnore: true*/ temp, { force: true });
    throw error;
  }
  return target;
}

async function exists(fullPath: string): Promise<boolean> {
  try {
    await stat(/*turbopackIgnore: true*/ fullPath);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

/** 백업 파일을 다시 읽습니다(저장 확인용). */
export async function readBackupFile(name: string): Promise<Buffer> {
  return readFile(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ backupRoot(), path.basename(name)));
}
