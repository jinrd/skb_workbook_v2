/**
 * 강사·관리자 계정을 만듭니다(관리 작업용).
 * 사용법: pnpm staff:create <아이디> <이름> <admin|user>
 * 비밀번호는 셸 기록에 남지 않도록 실행 중에 입력받습니다.
 */
import { stdin, stdout } from "node:process";
import { staffRoleSchema } from "@/lib/roles";
import { createInterface } from "node:readline/promises";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

// Better Auth username 플러그인의 기본 규칙과 같습니다. createUser는 이 검사를 하지 않아서 여기서 합니다.
const argsSchema = z.tuple([
  z
    .string()
    .regex(
      /^[a-zA-Z0-9_.]{3,30}$/,
      "아이디는 3~30자의 영문, 숫자, _, . 만 쓸 수 있습니다",
    ),
  z.string().trim().min(1, "이름을 입력하세요"),
  staffRoleSchema,
]);

// Better Auth 기본 비밀번호 길이 제한(8~128자)과 같습니다.
const passwordSchema = z
  .string()
  .min(8, "비밀번호는 8자 이상이어야 합니다")
  .max(128, "비밀번호는 128자 이하여야 합니다");

async function askPassword(): Promise<string> {
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    return await rl.question("비밀번호: ");
  } finally {
    rl.close();
  }
}

async function main() {
  const args = argsSchema.safeParse(process.argv.slice(2));
  if (!args.success) {
    console.error("사용법: pnpm staff:create <아이디> <이름> <admin|user>");
    console.error(z.prettifyError(args.error));
    process.exitCode = 1;
    return;
  }
  const [username, name, role] = args.data;

  const password = passwordSchema.safeParse(await askPassword());
  if (!password.success) {
    console.error(z.prettifyError(password.error));
    process.exitCode = 1;
    return;
  }

  const { user } = await auth().api.createUser({
    body: {
      // v1 강사에는 이메일이 없지만 Better Auth는 email이 필수라서 자리값을 넣습니다.
      email: `${username.toLowerCase()}@skb.local`,
      password: password.data,
      name,
      role,
      data: { username },
    },
  });

  console.log(
    `계정을 만들었습니다: ${username.toLowerCase()} (${role}), id ${user.id}`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db().destroy());
