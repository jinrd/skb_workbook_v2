import "server-only";
import { hash, verify } from "@node-rs/argon2";

/**
 * 강사·관리자 비밀번호 해시(argon2id, PHC 문자열).
 *
 * 새 해시는 라이브러리 기본값(argon2id, 19 MiB, 2회, 1스레드)을 씁니다.
 * v1 해시(64 MiB, 3회, 4스레드)는 파라미터가 해시 문자열 안에 들어 있어서
 * 따로 설정하지 않아도 검증됩니다.
 */
export async function hashPassword(password: string): Promise<string> {
  return hash(password);
}

/**
 * 해시 형식이 잘못되었으면 예외 대신 false를 돌려줍니다.
 * 로그인 화면에서는 "아이디 또는 비밀번호가 틀렸다"와 구분하지 않습니다.
 */
export async function verifyPassword(data: {
  hash: string;
  password: string;
}): Promise<boolean> {
  try {
    return await verify(data.hash, data.password);
  } catch {
    return false;
  }
}
