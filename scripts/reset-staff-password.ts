/**
 * 관리자(원장)·강사 계정의 비밀번호를 다시 정합니다(서버 관리 작업용).
 * 사용법: pnpm staff:reset-password <아이디>
 *
 * 화면에서는 원장 계정의 비밀번호를 바꾸지 않으므로(permissions.md), 분실 복구는 이 스크립트로만 합니다.
 * 비밀번호는 셸 기록에 남지 않도록 실행 중에 두 번 입력받습니다. 바꾸기 전에 대상 계정을 보여 주고 확인을 받습니다.
 * 그 계정의 로그인 세션은 모두 지워지고(모든 기기에서 로그아웃), 변경 기록에 남습니다(비밀번호는 기록하지 않음).
 * 운영 DB에서 실행하기 전에는 DB를 백업하세요(data-safety.md).
 */
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { z } from "zod";
import { db } from "@/lib/db";
import { findStaffByUsername, resetStaffPasswordFromServer } from "@/lib/staff";

// Better Auth 기본 비밀번호 길이 제한(8~128자)과 create-staff.ts와 같습니다.
const passwordSchema = z
  .string()
  .min(8, "비밀번호는 8자 이상이어야 합니다")
  .max(128, "비밀번호는 128자 이하여야 합니다");

const usernameSchema = z
  .string()
  .regex(/^[a-zA-Z0-9_.]{3,30}$/, "아이디는 3~30자의 영문, 숫자, _, . 만 쓸 수 있습니다");

const ROLE_LABEL = { admin: "원장", user: "강사" } as const;

async function main() {
  const username = usernameSchema.safeParse(process.argv[2]);
  if (!username.success || process.argv.length !== 3) {
    console.error("사용법: pnpm staff:reset-password <아이디>");
    // 아이디를 아예 안 넣었을 때는 사용법만 보여 줍니다.
    if (!username.success && process.argv[2] !== undefined) console.error(z.prettifyError(username.error));
    process.exitCode = 1;
    return;
  }

  const target = await findStaffByUsername(username.data);
  if (!target) {
    console.error(`아이디 "${username.data}" 계정이 없습니다.`);
    process.exitCode = 1;
    return;
  }

  const rl = createInterface({ input: stdin, output: stdout });
  try {
    console.log(`대상: ${target.name} (${ROLE_LABEL[target.role]}, ${username.data.toLowerCase()})`);
    const confirm = (await rl.question("이 계정의 비밀번호를 바꿉니다. 로그인 중인 기기는 모두 로그아웃됩니다. 계속할까요? (y/N): "))
      .trim()
      .toLowerCase();
    if (confirm !== "y") {
      console.log("취소했습니다. 아무것도 바꾸지 않았습니다.");
      return;
    }

    const first = passwordSchema.safeParse(await rl.question("새 비밀번호: "));
    if (!first.success) {
      console.error(z.prettifyError(first.error));
      process.exitCode = 1;
      return;
    }
    // 오타로 원장이 잠기지 않도록 한 번 더 받습니다.
    if ((await rl.question("새 비밀번호 확인: ")) !== first.data) {
      console.error("두 비밀번호가 다릅니다. 아무것도 바꾸지 않았습니다.");
      process.exitCode = 1;
      return;
    }

    const done = await resetStaffPasswordFromServer(target.userId, first.data);
    if (!done) {
      console.error("계정을 찾지 못해 바꾸지 못했습니다.");
      process.exitCode = 1;
      return;
    }
    console.log("비밀번호를 바꿨습니다. 새 비밀번호로 다시 로그인하세요.");
  } finally {
    rl.close();
  }
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db().destroy());
