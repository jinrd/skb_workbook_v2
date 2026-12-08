/** 없는 링크, 폐기된 링크, 다시 발급되어 끊긴 링크를 구분하지 않고 같은 안내를 보여 줍니다. */
export default function GuardianNotFound() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-2 p-6">
      <h1 className="text-xl font-semibold">사용할 수 없는 링크입니다</h1>
      <p className="text-base text-secondary-foreground">
        링크가 잘못되었거나 새로 발급되어 예전 링크가 끊겼습니다. 학원에 새 조회 링크를 요청해 주세요.
      </p>
    </main>
  );
}
