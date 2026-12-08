"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import type { MySubmission } from "@/lib/submissions";
import { formatDuration } from "@/lib/submission-schemas";
import { formatKstDate, formatKstTime } from "@/lib/time";
import { deleteSubmissionAction, loadPastSubmissionsAction } from "./actions";

/**
 * 이번 수업에 낸 내 제출(최근 순). 잘못 냈으면 제출 마감 전까지 지울 수 있습니다(그 줄 아래 펼침 확인).
 * 사진은 권한을 확인하는 /api/photos 경로로 썸네일을 보여 주고, 누르면 원본을 새 탭에 엽니다.
 */
export function MySubmissions({
  submissions,
  readOnly = false,
}: {
  submissions: MySubmission[];
  /** 지난 기록은 지울 수 없습니다(본인 삭제는 그 수업 제출 마감 전까지, 2026-12-06 결정). */
  readOnly?: boolean;
}) {
  const [confirmId, setConfirmId] = useState<string | null>(null);

  if (submissions.length === 0) {
    return <p className="text-sm text-secondary-foreground">아직 이번 수업에 제출한 기록이 없습니다.</p>;
  }
  return (
    <ul className="panel divide-y">
      {submissions.map((s) => (
        <li key={s.id} className="flex flex-col gap-2 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-base font-medium break-words">{s.taskName}</span>
              <span className="text-sm text-secondary-foreground tabular-nums">
                완성 {formatDuration(s.durationSeconds)}
                {s.photoIds.length > 0 && ` · 사진 ${s.photoIds.length}장`}
                {" · "}
                <span className="whitespace-nowrap">{formatKstTime(s.submittedAt)} 제출</span>
              </span>
            </div>
            {!readOnly && (
            <button
              type="button"
              aria-expanded={confirmId === s.id}
              aria-label={`${s.taskName} 제출 지우기`}
              onClick={() => setConfirmId(confirmId === s.id ? null : s.id)}
              className="btn-secondary size-11 shrink-0 px-0"
            >
              <Trash2 aria-hidden className="size-4" />
            </button>
            )}
          </div>
          {s.memo && <p className="text-sm whitespace-pre-line break-words">{s.memo}</p>}
          {s.photoIds.length > 0 && (
            <ul className="flex gap-2 overflow-x-auto">
              {s.photoIds.map((photoId, i) => (
                <li key={photoId} className="shrink-0">
                  <a
                    href={`/api/photos/${photoId}`}
                    target="_blank"
                    rel="noopener"
                    aria-label={`${s.taskName} 사진 ${i + 1} 크게 보기`}
                    className="block size-20 overflow-hidden rounded-lg border focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {/* 권한 확인 경로의 사진이라 next/image 최적화를 거치지 않습니다. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/photos/${photoId}?size=thumb`}
                      alt=""
                      loading="lazy"
                      className="size-full object-cover"
                    />
                  </a>
                </li>
              ))}
            </ul>
          )}
          {confirmId === s.id && <DeleteConfirm id={s.id} onCancel={() => setConfirmId(null)} />}
        </li>
      ))}
    </ul>
  );
}

function DeleteConfirm({ id, onCancel }: { id: string; onCancel: () => void }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);

  return (
    <div ref={ref} tabIndex={-1} className="flex flex-col gap-3 rounded-lg bg-secondary p-3 outline-none">
      <p className="text-sm">이 제출과 사진을 지웁니다. 지우면 되돌릴 수 없습니다.</p>
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className="btn-secondary flex-1">
          취소
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await deleteSubmissionAction(id);
              if (result.error) setError(result.error);
            })
          }
          className="btn-primary flex-1"
        >
          {pending ? "지우는 중…" : "지우기"}
        </button>
      </div>
    </div>
  );
}

type Group = { date: string; items: MySubmission[] };

/** KST 날짜별로 묶습니다(최근 순 유지). 날짜 경계를 브라우저 시간대로 나누지 않으려고 formatKstDate를 씁니다. */
function groupByKstDate(items: MySubmission[]): Group[] {
  const groups: Group[] = [];
  for (const item of items) {
    const date = formatKstDate(item.submittedAt);
    const last = groups[groups.length - 1];
    if (last && last.date === date) last.items.push(item);
    else groups.push({ date, items: [item] });
  }
  return groups;
}

/**
 * 이 반에서 내가 지난 수업에 낸 기록(읽기만, 2026-12-08 사용자 결정). 처음 30건은 서버가 그리고,
 * [더 보기]는 가장 오래된 제출 시각 앞의 30건을 서버 액션으로 가져옵니다.
 */
export function PastSubmissions({
  initial,
  initialHasMore,
}: {
  initial: MySubmission[];
  initialHasMore: boolean;
}) {
  const [items, setItems] = useState(initial);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (items.length === 0) {
    return <p className="text-sm text-secondary-foreground">이 반에서 지난 수업에 낸 기록이 아직 없습니다.</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      {groupByKstDate(items).map((group) => (
        <section key={group.date} aria-label={`${group.date} 제출`} className="flex flex-col gap-2">
          <h3 className="text-sm font-medium text-secondary-foreground tabular-nums">{group.date}</h3>
          <MySubmissions submissions={group.items} readOnly />
        </section>
      ))}
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      {hasMore && (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const oldest = items[items.length - 1];
              const result = await loadPastSubmissionsAction(oldest.submittedAt.toISOString());
              if (result.error || !result.rows) {
                setError(result.error ?? "기록을 불러올 수 없습니다.");
                return;
              }
              setError(null);
              setItems((prev) => [...prev, ...result.rows!]);
              setHasMore(result.hasMore ?? false);
            })
          }
          className="btn-secondary"
        >
          {pending ? "불러오는 중…" : "더 보기"}
        </button>
      )}
    </div>
  );
}
