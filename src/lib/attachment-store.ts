import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, rmdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "./env";

/**
 * 첨부(학생 사진) 저장소. ATTACHMENT_DIR(운영은 NAS 마운트) 아래에 상대 경로로 저장합니다.
 * 웹에 공개하지 않고, 권한을 확인한 경로로만 내려줍니다(다음 세션).
 * 경로는 실행 중에 ATTACHMENT_DIR에서 정해지므로 fs 호출에 turbopackIgnore를 붙여 빌드가 프로젝트 전체를
 * standalone 출력에 넣지 않게 합니다(빌드 경고 "Dynamic filesystem access").
 * 쓰기는 임시 파일에 쓴 뒤 rename합니다. 중간에 끊겨도 반쯤 쓴 파일이 최종 이름으로 남지 않습니다(tech-stack.md).
 */

export function attachmentRoot(): string {
  const configured = env().ATTACHMENT_DIR;
  if (configured) return path.resolve(configured);
  if (env().NODE_ENV === "production") {
    throw new Error("ATTACHMENT_DIR가 설정되지 않았습니다. 운영에서는 NAS 마운트 경로를 지정하세요.");
  }
  return path.resolve(process.cwd(), ".data", "attachments");
}

/** 상대 경로를 저장소 안의 절대 경로로. 저장소 밖으로 나가는 경로(../)는 거부합니다. */
function resolveInside(relativePath: string): string {
  const root = attachmentRoot();
  const full = path.resolve(root, relativePath);
  if (full !== root && !full.startsWith(root + path.sep)) {
    throw new Error("첨부 경로가 저장소 밖을 가리킵니다.");
  }
  return full;
}

/**
 * 파일 여러 개를 한 폴더(relativeDir)에 씁니다. 하나라도 실패하면 이 폴더를 지우고 오류를 던집니다.
 * files의 name은 폴더 안 파일 이름입니다(학생 이름 같은 개인정보를 넣지 않음).
 */
export async function writeFiles(
  relativeDir: string,
  files: { name: string; bytes: Uint8Array }[],
): Promise<void> {
  const dir = resolveInside(relativeDir);
  try {
    await mkdir(/*turbopackIgnore: true*/ dir, { recursive: true });
    for (const file of files) {
      const target = resolveInside(path.join(relativeDir, file.name));
      const temp = path.join(dir, `.${randomUUID()}.tmp`);
      await writeFile(/*turbopackIgnore: true*/ temp, file.bytes, { flag: "wx" });
      await rename(/*turbopackIgnore: true*/ temp, target);
    }
  } catch (error) {
    await removeDir(relativeDir);
    throw error;
  }
}

/** 폴더를 통째로 지웁니다. 없으면 아무 일도 하지 않습니다. */
export async function removeDir(relativeDir: string): Promise<void> {
  await rm(/*turbopackIgnore: true*/ resolveInside(relativeDir), { recursive: true, force: true });
}

/** 파일을 읽습니다. 없으면 null(정리됐거나 저장소가 끊긴 경우). 그 밖의 오류는 던집니다. */
export async function readAttachment(relativePath: string): Promise<Uint8Array<ArrayBuffer> | null> {
  try {
    return new Uint8Array(await readFile(/*turbopackIgnore: true*/ resolveInside(relativePath)));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

/**
 * 파일 여러 개를 지우고, 비게 된 폴더도 지웁니다(연간 정리 배치). 없는 파일은 지운 것으로 봅니다.
 * 하나가 실패해도 나머지는 계속 지우고, 지우지 못한 경로를 돌려줍니다.
 */
export async function removeFiles(relativePaths: readonly string[]): Promise<string[]> {
  const failed: string[] = [];
  const dirs = new Set<string>();
  for (const relativePath of relativePaths) {
    try {
      await rm(/*turbopackIgnore: true*/ resolveInside(relativePath), { force: true });
      dirs.add(path.posix.dirname(relativePath));
    } catch {
      failed.push(relativePath);
    }
  }
  // 제출 폴더(연/월/제출 id)가 비었으면 지웁니다. 비어 있지 않거나 없으면 그대로 둡니다.
  for (const dir of dirs) {
    if (dir === "." || dir === "") continue;
    await rmdir(/*turbopackIgnore: true*/ resolveInside(dir)).catch(() => undefined);
  }
  return failed;
}
