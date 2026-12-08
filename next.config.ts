import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 운영 PC의 Docker에서 `node server.js`로 실행합니다.
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  // <Link href>, router.push/replace에 없는 주소를 쓰면 타입 오류를 냅니다.
  typedRoutes: true,
  // pdfkit은 실행 중에 자기 폴더의 글꼴 데이터(AFM)를 fs로 읽어서 번들하지 않고 node_modules에서 그대로 씁니다.
  serverExternalPackages: ["pdfkit"],
  // 강사 화면 주소는 /teacher/dashboard입니다(v1과 같음).
  // /teacher만 입력한 경우 404 대신 강사 홈으로 보냅니다.
  async redirects() {
    return [
      {
        source: "/teacher",
        destination: "/teacher/dashboard",
        permanent: false,
      },
      // v1에서 보호자에게 나눠 준 링크는 /parent/<토큰>입니다. v2 주소는 /guardian/<토큰>이고 토큰 해시는 그대로 옮겼으므로,
      // 이미 나간 링크가 계속 열리도록 보냅니다. 영구(308)로 하면 브라우저가 기억하니 확정 전까지는 임시(307)입니다.
      {
        source: "/parent/:token",
        destination: "/guardian/:token",
        permanent: false,
      },
    ];
  },
  experimental: {
    // 운영 에러 스택이 원본 파일:줄로 나오도록 서버 소스맵을 만듭니다.
    // 실행할 때 NODE_OPTIONS=--enable-source-maps 가 함께 필요합니다.
    serverSourceMaps: true,
    // 학생 연습 제출(사진 포함)을 Server Action 하나로 받습니다. 사진은 휴대폰에서 긴 변 2048px JPEG로
    // 줄여 보내므로(1장 1~2MB) 반 설정 최대 20장도 이 안에 들어옵니다. 사진 장수·용량은 서버가 반 설정으로 다시 확인합니다.
    serverActions: {
      bodySizeLimit: "64mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
