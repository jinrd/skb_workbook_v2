import type { Metadata } from "next";
import { LogOut } from "lucide-react";
import { connection } from "next/server";
import { Suspense } from "react";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { getEntryTime } from "@/lib/student-entry";
import { getSubmitOptions, listMyPastSubmissions, listMySubmissions } from "@/lib/submissions";
import { getStudentSession } from "@/lib/student-session";
import { formatKstTime } from "@/lib/time";
import { exitAction } from "./actions";
import { MySubmissions, PastSubmissions } from "./my-submissions";
import { StudentTabs } from "./student-tabs";
import { SubmitForm } from "./submit-form";

export const metadata: Metadata = {
  title: "내 수업 | SKB 실습 기록",
  robots: { index: false, follow: false },
};

/**
 * 입장한 학생의 화면(휴대폰). 위에서부터 입장 정보 → 탭(제출하기 / 이번 수업 제출 내역) → [퇴실하기].
 * 학생은 본인 기록만 봅니다(세션의 학생·반·수업으로만 조회).
 */
export default function StudentPage({ searchParams }: PageProps<"/student">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 p-4 sm:p-6">
      <Suspense fallback={<StudentSkeleton />}>
        <StudentContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function StudentContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // 요청마다 세션을 확인하는 화면이라 미리 렌더링하지 않습니다.
  await connection();
  const session = await getStudentSession();
  if (!session && (await searchParams).exited === "1") {
    return (
      <div className="panel flex flex-col gap-2 p-6 sm:p-8">
        <h1 className="text-xl font-semibold">퇴실했습니다</h1>
        <p className="text-sm text-secondary-foreground">
          수고했습니다. 잘못 눌렀다면 수업 시간 안에 반 QR로 다시 입장하면 됩니다.
        </p>
      </div>
    );
  }
  if (!session) {
    return (
      <div className="panel flex flex-col gap-2 p-6 sm:p-8">
        <h1 className="text-xl font-semibold">입장한 수업이 없습니다</h1>
        <p className="text-sm text-secondary-foreground">
          수업 시간에 반 QR을 찍고 이름과 PIN으로 입장하세요. 퇴실하지 않으면 제출 마감에 자동으로 퇴실합니다.
        </p>
      </div>
    );
  }

  const [entryAt, options, submissions, past] = await Promise.all([
    getEntryTime(session.classId, session.studentId, session.classStart),
    getSubmitOptions(session.classId),
    listMySubmissions(session),
    listMyPastSubmissions(session, null),
  ]);

  return (
    <div className="panel flex flex-col gap-6 p-6 sm:p-8">
      <div className="flex flex-col gap-1">
        <p className="text-sm text-muted">{session.className}</p>
        <h1 className="text-2xl font-semibold tracking-tight">{session.studentName}님, 입장했습니다</h1>
      </div>

      <dl className="flex flex-col gap-2 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-secondary-foreground">입실</dt>
          <dd className="font-medium tabular-nums">{entryAt ? formatKstTime(entryAt) : "기록 없음"}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-secondary-foreground">제출 마감</dt>
          <dd className="font-medium tabular-nums">{formatKstTime(session.expiresAt)}</dd>
        </div>
      </dl>

      <StudentTabs
        historyCount={submissions.length}
        submitPanel={
          options.tasks.length === 0 ? (
            <p className="rounded-lg bg-secondary p-3 text-sm">
              이 반에 연습 과제가 아직 없어 제출할 수 없습니다. 강사에게 말하세요.
            </p>
          ) : (
            <SubmitForm
              tasks={options.tasks}
              maxFiles={options.maxFiles}
              maxFileSizeMb={options.maxFileSizeMb}
            />
          )
        }
        historyPanel={
          <>
            <section aria-labelledby="now-title" className="flex flex-col gap-3">
              <h2 id="now-title" className="text-base font-semibold">
                이번 수업
              </h2>
              <MySubmissions submissions={submissions} />
            </section>
            <section aria-labelledby="past-title" className="flex flex-col gap-3 border-t pt-6">
              <h2 id="past-title" className="text-base font-semibold">
                지난 기록
              </h2>
              <PastSubmissions initial={past.rows} initialHasMore={past.hasMore} />
            </section>
          </>
        }
      />

      <form action={exitAction} className="border-t pt-4">
        <button type="submit" className="btn-secondary w-full">
          <LogOut aria-hidden className="size-4" />
          퇴실하기
        </button>
        <p className="field-help mt-2">
          퇴실하면 이번 수업에 더 제출할 수 없습니다. 누르지 않으면 제출 마감({formatKstTime(session.expiresAt)})에
          자동으로 퇴실합니다.
        </p>
      </form>
    </div>
  );
}

function StudentSkeleton() {
  return (
    <LoadingRegion className="panel flex flex-col gap-6 p-6 sm:p-8">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-8 w-56" />
      </div>
      <Skeleton className="h-16" />
      <Skeleton className="h-11" />
    </LoadingRegion>
  );
}
