import type { ReactNode } from "react";

/**
 * 로딩 중 자리 표시. 실제 화면과 같은 높이로 그려 로딩이 끝나도 화면이 밀리지 않게 합니다.
 */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`skeleton ${className}`} />;
}

/**
 * Suspense fallback 바깥 틀. 눈에는 스켈레톤, 화면 읽기 프로그램에는 "불러오는 중"만 알립니다.
 * className에는 실제 화면 틀과 같은 배치(flex, gap)를 넘깁니다.
 */
export function LoadingRegion({
  className = "",
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">불러오는 중…</span>
      {children}
    </div>
  );
}
