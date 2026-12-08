import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { getJoinInfo } from "@/lib/student-entry";
import { getStudentSession } from "@/lib/student-session";
import { formatKstDayTime, formatKstTime } from "@/lib/time";
import { EnterForm } from "./enter-form";

export const metadata: Metadata = {
  title: "수업 입장 | SKB 실습 기록",
  // 반 QR 주소가 검색에 남지 않게 합니다.
  robots: { index: false, follow: false },
};

/**
 * 반 QR로 여는 학생 입장 화면. 학생이 휴대폰으로 엽니다(모바일 우선, PC도 같은 한 열).
 * 로그인 없이 열리는 공개 화면이라 반 이름과 수업 시간만 보여 줍니다(명단은 보여 주지 않음).
 */
export default function JoinPage({ params }: PageProps<"/join/[token]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 p-4 sm:p-6">
      <Suspense fallback={<JoinSkeleton />}>
        <JoinContent params={params} />
      </Suspense>
    </main>
  );
}

async function JoinContent({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  await connection();
  const now = new Date();
  const [info, session] = await Promise.all([getJoinInfo(token, now), getStudentSession()]);
  if (!info) notFound();

  return (
    <div className="panel flex flex-col gap-6 p-6 sm:p-8">
      <div className="flex flex-col gap-1">
        <p className="text-sm text-muted">수업 입장</p>
        <h1 className="text-2xl font-semibold tracking-tight">{info.className}</h1>
        {info.window && !info.archived && (
          <p className="text-sm text-secondary-foreground tabular-nums">
            오늘 수업 {formatKstTime(info.window.classStart)}–{formatKstTime(info.window.classEnd)} ·
            제출 마감 {formatKstTime(info.window.closesAt)}
          </p>
        )}
      </div>

      {session && (
        <p className="rounded-lg bg-secondary p-3 text-sm">
          {session.className}에 이미 입장했습니다.{" "}
          <Link href="/student" className="font-semibold text-primary underline">
            내 화면으로 가기
          </Link>
        </p>
      )}

      {info.archived ? (
        <p role="status" className="text-base">
          수업이 끝난 반이라 입장할 수 없습니다.
        </p>
      ) : info.window ? (
        <EnterForm joinToken={token} />
      ) : (
        <div role="status" className="flex flex-col gap-1">
          <p className="text-base font-medium">지금은 입장 시간이 아닙니다.</p>
          <p className="text-sm text-secondary-foreground tabular-nums">
            {info.next
              ? `다음 수업은 ${formatKstDayTime(info.next.classStart)}이고, ${formatKstTime(info.next.opensAt)}부터 입장할 수 있습니다.`
              : "이 반에는 아직 수업 시간표가 없습니다. 강사에게 물어보세요."}
          </p>
        </div>
      )}

      <p className="border-t pt-4 text-xs text-muted">시각은 모두 한국 시간입니다.</p>
    </div>
  );
}

function JoinSkeleton() {
  return (
    <LoadingRegion className="panel flex flex-col gap-6 p-6 sm:p-8">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-5 w-16" />
        <Skeleton className="h-8 w-40" />
      </div>
      <Skeleton className="h-[200px]" />
    </LoadingRegion>
  );
}
