/**
 * 사람이 입력한 이름(학생, 연습 과제)을 비교할 수 있는 한 가지 모양으로 맞춥니다.
 * 한글은 입력기에 따라 자모가 나뉘어 들어올 수 있어 NFC로 합치고, 앞뒤 공백을 지우고 가운데 공백은 하나로.
 * 저장과 같은 반 이름 겹침 확인이 모두 이 결과를 씁니다. Next.js 모듈을 import하지 않습니다.
 */
export function normalizeName(name: string): string {
  return name.normalize("NFC").trim().replace(/\s+/g, " ");
}
