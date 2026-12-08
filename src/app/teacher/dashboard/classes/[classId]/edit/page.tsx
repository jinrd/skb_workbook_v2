import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink, PageHeader } from "@/components/ui/page-header";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/authz";
import { getClassDetail } from "@/lib/classes";
import { FormNotice, ResetOnLeave } from "../../class-form-fields";
import { EditClassForm } from "./edit-class-form";

export const metadata: Metadata = {
  title: "반 수정 | SKB 실습 기록",
};

export default function EditClassPage({
  params,
}: PageProps<"/teacher/dashboard/classes/[classId]/edit">) {
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <Suspense fallback={<EditClassSkeleton />}>
        <AdminOnlyContent params={params} />
      </Suspense>
    </div>
  );
}

/** 관리자만 반을 고칩니다. 강사에게는 404를 보여 주므로 제목까지 확인 뒤에 그립니다. */
async function AdminOnlyContent({
  params,
}: {
  params: Promise<{ classId: string }>;
}) {
  const { classId } = await params;
  await requireAdmin();
  const detail = await getClassDetail(classId);
  if (!detail) notFound();

  return (
    <>
      <div className="flex flex-col gap-2">
        <BackLink href={`/teacher/dashboard/classes/${classId}`}>반 상세</BackLink>
        {/* 어느 반을 고치는지 제목 아래에 보입니다. */}
        <PageHeader title="반 수정" description={detail.name} />
      </div>

      {/* 보관된 반은 읽기 전용입니다. 주소로 직접 와도 폼 대신 안내를 보여 줍니다(저장 액션도 거부함). */}
      {detail.archivedAt ? (
        <FormNotice>
          보관된 반은 고칠 수 없습니다. 반 상세 맨 아래에서 보관을 해제한 뒤
          고치세요.
        </FormNotice>
      ) : (
        /*
          ResetOnLeave: 화면을 떠나면 입력값·오류 문구를 지웁니다.
          key: 다시 왔을 때 서버에서 새 데이터가 오면 폼을 새로 만듭니다. defaultValue는
          입력칸을 처음 만들 때만 쓰여서, key 없이는 props가 바뀌어도 옛 값이 남습니다.
          updatedAt은 저장할 때마다 바뀝니다.
        */
        <ResetOnLeave>
          <EditClassForm key={detail.updatedAt.getTime()} detail={detail} />
        </ResetOnLeave>
      )}

    </>
  );
}

/** 뒤로 링크·제목·칸 자리를 실제와 같은 높이로 그립니다. */
function EditClassSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-11 w-24" />
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-5 w-24" />
      </div>
      <Skeleton className="h-[262px] rounded-xl" />
      <Skeleton className="h-[230px] rounded-xl" />
      <Skeleton className="h-[230px] rounded-xl" />
    </LoadingRegion>
  );
}
