import type { Route } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import type { StudentRecords } from "@/lib/submission-records";
import { formatDuration } from "@/lib/submission-schemas";
import { formatKstDayTime, formatKstTime } from "@/lib/time";

/**
 * 학생별 제출 묶음(서버 컴포넌트). 사진은 권한을 확인하는 /api/photos 경로로만 불러옵니다.
 * 썸네일을 누르면 원본을 새 탭에 열고, 오른쪽 위 버튼으로 내려받습니다.
 * 모바일은 사진을 가로로 넘기고, PC는 격자로 여러 장 보여 줍니다(design-guide.md 기기별 구조).
 */
export function StudentRecordList({
  classId,
  records,
  showDate,
}: {
  classId: string;
  records: StudentRecords[];
  showDate: boolean;
}) {
  return (
    <div className="flex flex-col gap-4">
      {records.map((student) => (
        <section key={student.studentId} aria-labelledby={`student-${student.studentId}`} className="panel">
          <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b px-4 py-3">
            <h2 id={`student-${student.studentId}`} className="text-lg font-semibold break-words">
              <Link
                href={`/teacher/dashboard/students/${student.studentId}?classId=${classId}` as Route}
                className="hover:underline"
              >
                {student.studentName}
              </Link>
              {student.removedAt && <span className="ml-2 text-sm font-normal text-muted">(반에서 뺌)</span>}
            </h2>
            <p className="text-sm text-muted tabular-nums">
              제출 {student.submissions.length}건
            </p>
          </header>
          <ul className="divide-y">
            {student.submissions.map((s) => (
              <li key={s.id} className="flex flex-col gap-3 px-4 py-4">
                <div className="flex flex-col gap-0.5">
                  <p className="text-base font-medium break-words">
                    {s.taskName}
                    <span className="ml-2 text-sm font-normal text-muted tabular-nums">
                      완성 {formatDuration(s.durationSeconds)}
                    </span>
                  </p>
                  <p className="text-sm text-muted tabular-nums">
                    {showDate ? formatKstDayTime(s.submittedAt) : formatKstTime(s.submittedAt)} 제출
                  </p>
                </div>
                {s.memo && <p className="text-sm whitespace-pre-line break-words">{s.memo}</p>}
                {s.photoIds.length > 0 && (
                  <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:grid md:grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] md:overflow-visible md:px-0">
                    {s.photoIds.map((photoId, i) => (
                      <li key={photoId} className="relative size-32 shrink-0 md:aspect-square md:size-auto">
                        <a
                          href={`/api/photos/${photoId}`}
                          target="_blank"
                          rel="noopener"
                          aria-label={`${student.studentName} ${s.taskName} 사진 ${i + 1} 크게 보기`}
                          className="block size-full overflow-hidden rounded-lg border focus-visible:ring-2 focus-visible:ring-primary"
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
                        <a
                          href={`/api/photos/${photoId}?download=1`}
                          download
                          aria-label={`${student.studentName} ${s.taskName} 사진 ${i + 1} 내려받기`}
                          className="absolute top-1 right-1 inline-flex size-11 items-center justify-center rounded-lg bg-card/90 focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <Download aria-hidden className="size-4" />
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
