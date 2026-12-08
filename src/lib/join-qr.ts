import "server-only";
import QRCode from "qrcode";
import { env } from "./env";

/**
 * 반 QR(학생 입장 주소). 서버에서 SVG 문자열로 만듭니다(qrcode, 2026-12-06 결정).
 * QR은 인식률을 위해 화면 색 변수와 무관하게 검정/흰색으로 고정합니다.
 */

/** 학생이 여는 입장 주소. 서비스 기본 주소(BETTER_AUTH_URL) 기준입니다. */
export function joinUrl(joinToken: string): string {
  return new URL(`/join/${joinToken}`, env().BETTER_AUTH_URL).toString();
}

export async function joinQrSvg(url: string): Promise<string> {
  return QRCode.toString(url, {
    type: "svg",
    margin: 2,
    errorCorrectionLevel: "M",
    color: { dark: "#000000", light: "#ffffff" },
  });
}
