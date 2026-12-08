import { describe, expect, it } from "vitest";
import { readJpegSize } from "./jpeg";

/** SOI + APP0(짧게) + SOF0(가로·세로) + SOS 로 된 최소 JPEG 머리 */
function fakeJpeg(width: number, height: number, sof = 0xc0): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8,
    0xff, 0xe0, 0x00, 0x04, 0x00, 0x00,
    0xff, sof, 0x00, 0x11, 0x08, height >> 8, height & 0xff, width >> 8, width & 0xff, 0x03,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0xff, 0xda, 0x00, 0x02,
  ]);
}

describe("readJpegSize", () => {
  it("SOF0·SOF2(프로그레시브)에서 가로·세로", () => {
    expect(readJpegSize(fakeJpeg(2048, 1536))).toEqual({ width: 2048, height: 1536 });
    expect(readJpegSize(fakeJpeg(1536, 2048, 0xc2))).toEqual({ width: 1536, height: 2048 });
  });

  it("JPEG가 아니면 null(HTML, PNG, 빈 파일, 잘린 파일)", () => {
    expect(readJpegSize(new TextEncoder().encode("<html><script>"))).toBeNull();
    expect(readJpegSize(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]))).toBeNull();
    expect(readJpegSize(new Uint8Array())).toBeNull();
    expect(readJpegSize(fakeJpeg(100, 100).slice(0, 12))).toBeNull();
  });

  it("크기 정보 없이 이미지 데이터가 시작되면 null", () => {
    expect(readJpegSize(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0x00, 0x02]))).toBeNull();
  });
});
