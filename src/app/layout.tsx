import type { Metadata, Viewport } from "next";
// Pretendard 가변 글꼴. 글자 범위별로 나뉜 파일 중 화면에 필요한 것만 받습니다.
// 파일은 빌드 때 우리 정적 파일로 복사되어 외부 CDN 요청이 없습니다.
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "SKB 실습 기록",
  description: "SKB 미용학원 실습 기록과 학생 관리",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
