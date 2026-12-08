import { reportClientError } from "./lib/report-client-error";

// 에러 경계(error.tsx) 밖에서 난 브라우저 에러도 서버 로그로 보냅니다.
window.addEventListener("error", (event) => {
  reportClientError(event.error ?? event.message, "window");
});

window.addEventListener("unhandledrejection", (event) => {
  reportClientError(event.reason, "unhandledrejection");
});
