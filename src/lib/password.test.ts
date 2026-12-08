import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password";

// v1(`argon2` npm 패키지 기본값)으로 만든 해시입니다. 테스트 전용 가짜 비밀번호이며 실제 계정과 무관합니다.
// 2026-11-30에 v1 node_modules의 argon2.hash("v1-fixture-only")로 만들었습니다.
const V1_HASH =
  "$argon2id$v=19$m=65536,p=4,t=3$nBEdQnn6W8zEpodLyjqpVw$xn+YeQoz5ZDAo78AZ5+/SGbEIJjJmlMz+JdO4sreqyk";
const V1_PASSWORD = "v1-fixture-only";

describe("verifyPassword", () => {
  it("v1 해시를 맞는 비밀번호로 검증한다", async () => {
    await expect(
      verifyPassword({ hash: V1_HASH, password: V1_PASSWORD }),
    ).resolves.toBe(true);
  });

  it("v1 해시에 틀린 비밀번호는 false다", async () => {
    await expect(
      verifyPassword({ hash: V1_HASH, password: "wrong" }),
    ).resolves.toBe(false);
  });

  it("깨진 해시는 예외 없이 false다", async () => {
    await expect(
      verifyPassword({ hash: "not-a-hash", password: V1_PASSWORD }),
    ).resolves.toBe(false);
  });
});

describe("hashPassword", () => {
  it("argon2id PHC 문자열을 만들고, 그 해시로 검증된다", async () => {
    const hashed = await hashPassword("new-password");

    expect(hashed.startsWith("$argon2id$v=19$")).toBe(true);
    await expect(
      verifyPassword({ hash: hashed, password: "new-password" }),
    ).resolves.toBe(true);
  });

  it("같은 비밀번호도 매번 다른 해시가 나온다", async () => {
    const a = await hashPassword("same");
    const b = await hashPassword("same");

    expect(a).not.toBe(b);
  });
});
