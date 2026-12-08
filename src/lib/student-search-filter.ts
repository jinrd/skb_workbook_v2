/**
 * 학생 찾기 검색어(2026-12-08). Next.js 모듈을 import하지 않아 테스트에서도 씁니다.
 * 주소의 q 값은 믿지 않고 여기서 다듬습니다.
 */

export const STUDENT_SEARCH_MAX = 30;
/** 한 화면에 보여 줄 최대 학생 수. 넘으면 화면에서 "더 좁혀 검색하세요"로 알립니다. */
export const STUDENT_SEARCH_LIMIT = 100;

/** 주소의 q → 앞뒤 공백을 뗀 검색어(최대 30자). 없거나 배열이면 빈 문자열(전체 보기). */
export function parseStudentSearch(params: Record<string, string | string[] | undefined>): string {
  const raw = params.q;
  const value = Array.isArray(raw) ? raw[0] : raw;
  return (value ?? "").trim().slice(0, STUDENT_SEARCH_MAX);
}

/** ILIKE 패턴용으로 `%`, `_`, `\`를 글자 그대로 찾게 바꿉니다. */
export function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, (c) => `\\${c}`);
}
