import "server-only";
import { db } from "./db";
import { escapeLike, STUDENT_SEARCH_LIMIT } from "./student-search-filter";

export type StudentSearchClass = {
  name: string;
  archived: boolean;
  /** 반에서 뺀 학생이면 true */
  removed: boolean;
};

export type StudentSearchRow = {
  id: string;
  name: string;
  classes: StudentSearchClass[];
};

/**
 * 이름에 검색어가 들어간 학생을 이름순으로 찾습니다(빈 검색어는 전체). 잘렸는지 알 수 있게 LIMIT + 1명까지 읽습니다.
 * 권한은 확인하지 않습니다. 관리자 화면에서 requireAdmin 뒤에만 부르세요(모든 반의 학생이 나옵니다).
 */
export async function searchStudents(term: string): Promise<StudentSearchRow[]> {
  const students = await db()
    .selectFrom("students")
    .select(["id", "name"])
    .$if(term !== "", (qb) => qb.where("name", "ilike", `%${escapeLike(term)}%`))
    .orderBy("name")
    .orderBy("id")
    .limit(STUDENT_SEARCH_LIMIT + 1)
    .execute();
  if (students.length === 0) return [];

  const enrollments = await db()
    .selectFrom("class_students as cs")
    .innerJoin("classes", "classes.id", "cs.classId")
    .select(["cs.studentId", "classes.name", "classes.archivedAt", "cs.removedAt"])
    .where("cs.studentId", "in", students.map((s) => s.id))
    .orderBy("classes.name")
    .execute();

  return students.map((s) => ({
    ...s,
    classes: enrollments
      .filter((e) => e.studentId === s.id)
      .map((e) => ({ name: e.name, archived: e.archivedAt !== null, removed: e.removedAt !== null })),
  }));
}
