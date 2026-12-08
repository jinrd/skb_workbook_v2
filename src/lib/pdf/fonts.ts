import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * PDF 글꼴(Pretendard OTF, src/assets/fonts). 경로가 고정이라 빌드가 standalone 출력에 이 파일을 함께 넣습니다.
 * 한 번 읽으면 프로세스 안에 둡니다.
 */
let cached: Promise<{ regular: Buffer; bold: Buffer }> | undefined;

export function loadPdfFonts() {
  cached ??= Promise.all([
    readFile(path.join(process.cwd(), "src", "assets", "fonts", "Pretendard-Regular.otf")),
    readFile(path.join(process.cwd(), "src", "assets", "fonts", "Pretendard-SemiBold.otf")),
  ])
    .then(([regular, bold]) => ({ regular, bold }))
    .catch((error: unknown) => {
      cached = undefined;
      throw error;
    });
  return cached;
}
