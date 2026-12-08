import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, Search } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/authz";
import { searchStudents, type StudentSearchRow } from "@/lib/student-search";
import {
  parseStudentSearch,
  STUDENT_SEARCH_LIMIT,
  STUDENT_SEARCH_MAX,
} from "@/lib/student-search-filter";
import { FormNotice, inputClass } from "../classes/class-form-fields";

export const metadata: Metadata = {
  title: "학생 | SKB 실습 기록",
};

const PATH = "/teacher/dashboard/students";

export default function StudentSearchPage({
  searchParams,
}: PageProps<"/teacher/dashboard/students">) {
  return (
    <div className="flex max-w-4xl flex-col gap-6">
      {/* 페이지 머리도 권한 확인 뒤에 그립니다. 강사에게는 이 화면이 있다는 것도 보이지 않게 합니다. */}
      <Suspense fallback={<StudentSearchSkeleton />}>
        <StudentSearchContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/**
 * 관리자만 봅니다(강사는 404). 모든 반의 학생을 이름으로 찾아 학생 상세로 갑니다.
 * 관리자가 사무실 PC에서 쓰는 화면이고 모바일도 같은 흐름입니다(PC는 표, 모바일은 카드로 배치만 다름).
 */
async function StudentSearchContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const term = parseStudentSearch(await searchParams);
  const rows = await searchStudents(term);
  const truncated = rows.length > STUDENT_SEARCH_LIMIT;
  const shown = truncated ? rows.slice(0, STUDENT_SEARCH_LIMIT) : rows;

  return (
    <>
      <PageHeader title="학생" description="모든 반의 학생을 이름으로 찾습니다." />

      <Form action={PATH} className="flex flex-col gap-2 md:flex-row md:items-end">
        <div className="flex flex-1 flex-col gap-1.5">
          <label htmlFor="student-q" className="text-sm font-medium">
            학생 이름
          </label>
          {/* 입력값은 주소의 q로 다시 채웁니다. 주소가 바뀌면 key가 바뀌어 새 값이 들어갑니다. */}
          <input
            key={term}
            id="student-q"
            name="q"
            type="search"
            maxLength={STUDENT_SEARCH_MAX}
            defaultValue={term}
            autoComplete="off"
            placeholder="이름의 일부를 입력하세요"
            className={inputClass}
          />
        </div>
        <div className="flex gap-2">
          <button type="submit" className="btn-primary">
            <Search aria-hidden className="size-4" />
            찾기
          </button>
          {term !== "" && (
            <Link href={PATH} className="btn-secondary">
              전체 보기
            </Link>
          )}
        </div>
      </Form>

      {shown.length === 0 ? (
        <EmptyState
          title={term ? `'${term}'과(와) 맞는 학생이 없습니다` : "아직 등록된 학생이 없습니다"}
          description={
            term
              ? "이름의 일부만 입력해 보세요. 반에서 뺀 학생도 찾을 수 있습니다."
              : "학생은 반 화면의 명단에서 등록합니다."
          }
        />
      ) : (
        <>
          {truncated && (
            <FormNotice>
              학생이 {STUDENT_SEARCH_LIMIT}명을 넘어 앞의 {STUDENT_SEARCH_LIMIT}명만 보입니다. 이름으로 더 좁혀 검색하세요.
            </FormNotice>
          )}
          <StudentTable rows={shown} />
          <StudentCards rows={shown} />
        </>
      )}
    </>
  );
}

/** 같은 이름의 학생을 구분하도록 반을 이어 보여 줍니다. 보관된 반과 뺀 반은 글자로 밝힙니다. */
function ClassText({ row }: { row: StudentSearchRow }) {
  if (row.classes.length === 0) return <span className="text-muted">등록된 반 없음</span>;
  return (
    <>
      {row.classes.map((c, i) => (
        <span key={i} className={c.removed ? "text-muted" : undefined}>
          {i > 0 && ", "}
          {c.name}
          {c.archived && " (보관)"}
          {c.removed && " (뺌)"}
        </span>
      ))}
    </>
  );
}

function StudentTable({ rows }: { rows: StudentSearchRow[] }) {
  return (
    <div className="panel hidden overflow-hidden md:block">
      <table className="w-full table-fixed text-left text-sm">
        <thead className="border-b bg-secondary/60 text-xs font-medium text-muted">
          <tr>
            <th scope="col" className="w-[35%] px-4 py-3 font-medium">이름</th>
            <th scope="col" className="px-4 py-3 font-medium">반</th>
            <th scope="col" className="w-12 px-4 py-3">
              <span className="sr-only">이동</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row) => (
            <tr key={row.id} className="relative transition-colors hover:bg-secondary">
              <td className="px-4 py-3">
                <Link
                  href={`/teacher/dashboard/students/${row.id}`}
                  className="block truncate text-base font-medium after:absolute after:inset-0"
                >
                  {row.name}
                </Link>
              </td>
              <td className="px-4 py-3 text-secondary-foreground">
                <ClassText row={row} />
              </td>
              <td className="px-4 py-3 text-muted">
                <ChevronRight aria-hidden className="size-4" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StudentCards({ rows }: { rows: StudentSearchRow[] }) {
  return (
    <ul className="flex flex-col gap-3 md:hidden">
      {rows.map((row) => (
        <li key={row.id}>
          <Link
            href={`/teacher/dashboard/students/${row.id}`}
            className="panel flex items-center gap-3 p-4 transition-colors active:bg-secondary"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="truncate text-base font-semibold">{row.name}</p>
              <p className="text-sm text-secondary-foreground">
                <ClassText row={row} />
              </p>
            </div>
            <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function StudentSearchSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Skeleton className="h-8 w-20" />
        <Skeleton className="h-5 w-48" />
      </div>
      <Skeleton className="h-[72px] rounded-xl" />
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-[72px] rounded-xl" />
      ))}
    </LoadingRegion>
  );
}
