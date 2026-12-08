/**
 * 받은 파일이 정말 JPEG인지 앞부분 바이트로 확인하고 가로·세로를 읽습니다(순수 함수).
 * 브라우저가 보낸 형식(Content-Type)은 믿지 않습니다. v1은 이것을 믿어 HTML 파일도 그대로 내려줬습니다.
 */
export function readJpegSize(bytes: Uint8Array): { width: number; height: number } | null {
  // SOI(FF D8) 다음에 마커(FF)가 와야 합니다.
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return null;

  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1];
    // 채움 바이트(FF FF)는 건너뜁니다.
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    // 길이가 없는 마커(RSTn, TEM)
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      offset += 2;
      continue;
    }
    // 이미지 데이터(SOS)나 끝(EOI)까지 크기 정보가 없으면 잘못된 파일입니다.
    if (marker === 0xda || marker === 0xd9) return null;

    const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (length < 2) return null;
    // SOF0~SOF15 중 DHT(C4)·JPG(C8)·DAC(CC)를 뺀 것이 프레임 머리입니다.
    const isSof =
      marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isSof) {
      if (offset + 9 > bytes.length) return null;
      const height = (bytes[offset + 5] << 8) | bytes[offset + 6];
      const width = (bytes[offset + 7] << 8) | bytes[offset + 8];
      return width > 0 && height > 0 ? { width, height } : null;
    }
    offset += 2 + length;
  }
  return null;
}
