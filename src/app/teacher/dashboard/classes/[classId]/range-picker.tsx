import type { Route } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, quickRanges, RECORD_MAX_DAYS, type RecordRange } from "@/lib/record-filters";
import { FormNotice } from "../class-form-fields";

/**
 * 반 기록·출석 탭의 기간 고르기(서버 컴포넌트). 주소의 from·to(GET)로 보내 공유·뒤로 가기가 됩니다.
 * 기간 규칙은 record-filters.ts(KST 날짜, 끝 날 포함, 최대 31일)입니다.
 */
export function RangePicker({
  base,
  range,
  invalid,
  now,
  noun,
}: {
  base: string;
  range: RecordRange;
  invalid: boolean;
  now: Date;
  /** 잘못된 기간 안내에 쓰는 말. 예) "기록", "출석" */
  noun: string;
}) {
  const href = (from: string, to: string) => `${base}?from=${from}&to=${to}` as Route;
  const shift = (days: number) => href(addDays(range.from, days), addDays(range.to, days));

  return (
    <section aria-label="기간" className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Link href={shift(-range.days)} aria-label="이전 기간" className="btn-secondary size-11 shrink-0 px-0">
          <ChevronLeft aria-hidden className="size-4" />
        </Link>
        <p className="flex-1 text-center text-base font-semibold tabular-nums">
          <RangeLabel range={range} />
        </p>
        <Link href={shift(range.days)} aria-label="다음 기간" className="btn-secondary size-11 shrink-0 px-0">
          <ChevronRight aria-hidden className="size-4" />
        </Link>
      </div>
      <div className="flex flex-wrap gap-2">
        {quickRanges(now).map((q) => (
          <Link
            key={q.label}
            href={href(q.from, q.to)}
            aria-current={q.from === range.from && q.to === range.to ? "true" : undefined}
            className="btn-secondary whitespace-nowrap aria-[current]:border-primary aria-[current]:text-primary"
          >
            {q.label}
          </Link>
        ))}
      </div>
      </div>
      <form action={base} className="grid grid-cols-2 items-end gap-3 md:flex">
        <label className="field-label min-w-0 md:min-w-36 md:flex-1">
          시작일
          <input type="date" name="from" defaultValue={range.from} required className="field-input" />
        </label>
        <label className="field-label min-w-0 md:min-w-36 md:flex-1">
          끝 날
          <input type="date" name="to" defaultValue={range.to} required className="field-input" />
        </label>
        <button type="submit" className="btn-primary col-span-2 md:col-auto">
          보기
        </button>
      </form>
      {invalid && (
        <FormNotice>
          기간을 읽을 수 없어 오늘 {noun}을 보여 줍니다. 시작일이 끝 날보다 앞이고, 최대 {RECORD_MAX_DAYS}일까지 볼 수
          있습니다.
        </FormNotice>
      )}
    </section>
  );
}

function RangeLabel({ range }: { range: RecordRange }) {
  const label = (text: string) => {
    const [y, m, d] = text.split("-").map(Number);
    const weekday = ["일", "월", "화", "수", "목", "금", "토"][new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
    return `${y}년 ${m}월 ${d}일 (${weekday})`;
  };
  if (range.days === 1) return <>{label(range.from)}</>;
  return (
    <>
      {label(range.from)} ~ {label(range.to)}
    </>
  );
}
