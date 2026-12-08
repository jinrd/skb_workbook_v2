import Link from "next/link";

/**
 * 강사 화면 안에서 notFound()가 나면 이 화면을 사이드바·하단 탭 안에 그립니다.
 * 없는 반과 남의 반(권한 없음)을 구분하지 않습니다. 다른 반이 있다는 사실도 알리지 않기 위해서입니다.
 * (node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/not-found.md)
 */
export default function DashboardNotFound() {
  return (
    <div className="flex max-w-xl flex-col items-start gap-6 pt-4">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          화면을 찾을 수 없습니다
        </h1>
        <p className="text-sm text-muted">
          주소가 바뀌었거나, 담당하지 않는 반입니다. 반 목록에서 다시
          골라 주세요.
        </p>
      </div>
      <Link href="/teacher/dashboard/classes" className="btn-primary">
        반 목록으로
      </Link>
    </div>
  );
}
