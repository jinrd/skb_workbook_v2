"use client";

import { useEffect, useState, useTransition } from "react";
import { Check, Copy, Link2, RefreshCw, Trash2 } from "lucide-react";
import { issueGuardianLinkAction, revokeGuardianLinkAction } from "./guardian-actions";

/**
 * 보호자 조회 링크 카드. 발급한 주소는 이 화면에서 한 번만 보여 줍니다(서버에는 해시만 있음).
 * 다시 발급·폐기는 그 자리에 펼쳐 확인합니다(브라우저 확인창 없음).
 */
export function GuardianCard({
  studentId,
  status,
}: {
  studentId: string;
  /** 서버가 계산한 상태(시각은 KST 문자열) */
  status: { kind: "none" } | { kind: "revoked"; revokedAt: string } | { kind: "active"; createdAt: string; lastAccessed: string | null };
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState<"ok" | "fail" | null>(null);
  const [confirm, setConfirm] = useState<"reissue" | "revoke" | null>(null);
  const [pending, startTransition] = useTransition();

  // 화면을 떠나면(숨겨진 화면 포함) 주소를 비웁니다(ui.md).
  useEffect(() => () => setUrl(null), []);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  const active = status.kind === "active";

  function issue() {
    startTransition(async () => {
      const result = await issueGuardianLinkAction(studentId);
      setUrl(result.url ?? null);
      setConfirm(null);
      setCopied(null);
    });
  }
  function revoke() {
    startTransition(async () => {
      await revokeGuardianLinkAction(studentId);
      setUrl(null);
      setConfirm(null);
    });
  }

  return (
    <section aria-labelledby="guardian-title" className="panel flex flex-col gap-3 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="guardian-title" className="flex items-center gap-2 text-xl font-semibold">
          <Link2 aria-hidden className="size-5" />
          보호자 조회 링크
        </h2>
        <span className={active ? "text-sm font-medium" : "text-sm text-muted"}>
          {status.kind === "active" ? "사용 중" : status.kind === "revoked" ? "폐기됨" : "발급 안 함"}
        </span>
      </div>
      <p className="text-sm text-secondary-foreground">
        링크를 받은 보호자는 로그인 없이 자녀의 오늘 상태와 최근 30일 입퇴실 기록만 볼 수 있습니다(지금 등록된 반만).
      </p>
      {status.kind === "active" && (
        <p className="text-sm text-muted tabular-nums">
          {status.createdAt} 발급 · 마지막 조회 {status.lastAccessed ?? "아직 없음"}
        </p>
      )}
      {status.kind === "revoked" && <p className="text-sm text-muted tabular-nums">{status.revokedAt} 폐기</p>}

      {url && (
        <div className="flex flex-col gap-2 rounded-lg bg-secondary p-3" role="status">
          <p className="text-sm">
            새 링크입니다. 이 화면을 닫으면 다시 볼 수 없으니 지금 복사해 보호자에게 보내세요.
          </p>
          <code className="block rounded-md border bg-background p-2 text-sm break-all select-all">{url}</code>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn-secondary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url);
                  setCopied("ok");
                } catch {
                  setCopied("fail");
                }
              }}
            >
              {copied === "ok" ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
              링크 복사
            </button>
            <button type="button" className="btn-secondary" onClick={() => setUrl(null)}>
              닫기
            </button>
            <span aria-live="polite" className="text-sm text-muted">
              {copied === "ok" ? "복사했습니다." : copied === "fail" ? "자동 복사에 실패했습니다. 직접 복사해 주세요." : ""}
            </span>
          </div>
        </div>
      )}

      {confirm ? (
        <div className="flex flex-col gap-3 rounded-lg bg-secondary p-3 md:p-4">
          <p className="text-sm">
            {confirm === "reissue"
              ? "예전 링크는 바로 쓸 수 없게 됩니다. 이미 보낸 링크가 있으면 보호자에게 새 링크를 다시 보내야 합니다."
              : "이 링크는 바로 쓸 수 없게 됩니다. 필요하면 나중에 다시 발급할 수 있습니다."}
          </p>
          <div className="flex gap-2 md:justify-end">
            <button type="button" className="btn-secondary flex-1 md:flex-none" onClick={() => setConfirm(null)}>
              취소
            </button>
            <button
              type="button"
              disabled={pending}
              className="btn-primary flex-1 md:flex-none"
              onClick={confirm === "reissue" ? issue : revoke}
            >
              {pending ? "처리 중…" : confirm === "reissue" ? "새로 발급" : "폐기"}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {active ? (
            <>
              <button type="button" className="btn-secondary" onClick={() => setConfirm("reissue")}>
                <RefreshCw aria-hidden className="size-4" />
                새로 발급
              </button>
              <button type="button" className="btn-secondary" onClick={() => setConfirm("revoke")}>
                <Trash2 aria-hidden className="size-4" />
                폐기
              </button>
            </>
          ) : (
            <button type="button" disabled={pending} className="btn-primary" onClick={issue}>
              {pending ? "발급 중…" : "링크 발급"}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
