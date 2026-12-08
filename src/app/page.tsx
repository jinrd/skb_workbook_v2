import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center p-4 sm:p-6">
      <div className="flex flex-col gap-6 rounded-xl border bg-card p-6 text-center sm:p-8">
        <div className="flex flex-col gap-2">
          <h1 className="text-xl font-bold">SKB 실습 기록</h1>
          <p className="text-sm leading-relaxed text-muted">
            수업 시간에 반별 QR 코드로 접속해
            <br />
            이름과 PIN을 확인한 뒤 연습 결과를 제출해 주세요.
          </p>
        </div>

        <Link href="/teacher/login" className="btn-primary">
          강사 / 관리자 로그인
        </Link>

        <p className="border-t pt-4 text-xs text-muted">
          모든 시각은 한국 시간(Asia/Seoul) 기준입니다.
        </p>
      </div>
    </main>
  );
}
