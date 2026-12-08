import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { History, Pencil } from "lucide-react";
import { BackLink, PageHeader } from "@/components/ui/page-header";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireClassAccess } from "@/lib/authz";
import {
  listAssignableTeachers,
  listClassTeachers,
} from "@/lib/class-teachers";
import { listClassSchedules } from "@/lib/class-schedules";
import { getClassDetail, getJoinToken } from "@/lib/classes";
import { formatKstDate, formatKstDateTime } from "@/lib/time";
import { FormCard, FormNotice, ResetOnLeave } from "../class-form-fields";
import { SETTING_DISPLAY, SETTING_GROUPS } from "../class-setting-display";
import { ArchiveCard } from "./archive-card";
import { ClassTabs } from "./class-tabs";
import { JoinQrCard } from "./join-qr-card";
import { ScheduleCard } from "./schedule-card";
import { TeachersCard } from "./teachers-card";

export const metadata: Metadata = {
  title: "반 상세 | SKB 실습 기록",
};

export default function ClassDetailPage({
  params,
}: PageProps<"/teacher/dashboard/classes/[classId]">) {
  return (
    <div className="flex max-w-2xl flex-col gap-2">
      {/* 데이터 없이 그릴 수 있으므로 Suspense 밖에 둬 로딩 중에도 보입니다. */}
      <BackLink href="/teacher/dashboard/classes">반 목록</BackLink>
      <Suspense fallback={<ClassDetailSkeleton />}>
        <ClassDetailContent params={params} />
      </Suspense>
    </div>
  );
}

/** 주소의 classId를 읽고, 접근 권한을 확인한 뒤 반 정보를 그립니다. */
async function ClassDetailContent({
  params,
}: {
  params: Promise<{ classId: string }>;
}) {
  const { classId } = await params;
  const session = await requireClassAccess(classId);
  const isAdmin = session.role === "admin";
  // 조회는 서로 기다릴 필요가 없어 함께 보냅니다. 지정 후보는 관리자에게만 필요합니다.
  const [detail, teachers, assignable, schedules, joinToken] = await Promise.all([
    getClassDetail(classId),
    listClassTeachers(classId),
    isAdmin ? listAssignableTeachers(classId) : undefined,
    listClassSchedules(classId),
    getJoinToken(classId),
  ]);
  if (!detail || !joinToken) notFound();
  // 보관된 반은 읽기 전용입니다. 고치는 버튼과 담당 강사 추가·해제를 숨깁니다(서버 액션도 거부함).
  const archivedAt = detail.archivedAt;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={detail.name}
        description={detail.description}
        actions={
          // 반 수정은 관리자만 합니다. 강사는 보기만 합니다(permissions.md).
          // 자주 하는 일이 아니므로 보조 버튼으로 둡니다.
          isAdmin && (
            <>
              {/* 이 반으로 걸러진 변경 기록(관리자만). */}
              <Link
                href={`/teacher/dashboard/audit-logs?classId=${classId}`}
                className="btn-secondary"
              >
                <History aria-hidden className="size-4" />
                변경 기록
              </Link>
              {!archivedAt && (
                <Link
                  href={`/teacher/dashboard/classes/${classId}/edit`}
                  className="btn-secondary"
                >
                  <Pencil aria-hidden className="size-4" />
                  반 수정
                </Link>
              )}
            </>
          )
        }
      />

      <ClassTabs classId={classId} />

      {/*
        폼(반 만들기·수정)과 같은 카드와 같은 행 모양입니다. 값은 폼의 숫자 칸과 같은 가로 위치에
        두어 상세 ↔ 수정을 오가도 같은 자리에서 읽힙니다.
      */}
      {archivedAt && (
        <FormNotice>
          {formatKstDate(archivedAt)}에 보관된 반입니다. 기록은 볼 수 있지만 고칠
          수 없습니다.
        </FormNotice>
      )}

      <div className="flex flex-col gap-6">
        {/* 수업 때마다 쓰는 카드라 맨 위에 둡니다. QR 새로 만들기는 관리자만. */}
        <JoinQrCard
          classId={classId}
          joinToken={joinToken}
          archived={archivedAt !== null}
          canRegenerate={isAdmin}
        />

        {/* 시간표는 관리자만 고칩니다(2026-12-06 결정). 보관된 반은 읽기 전용입니다. */}
        <ScheduleCard
          classId={classId}
          schedules={schedules}
          preEntryMinutes={detail.preEntryMinutes}
          gracePeriodMinutes={detail.gracePeriodMinutes}
          editable={isAdmin && !archivedAt}
        />

        <TeachersCard
          classId={classId}
          teachers={teachers}
          assignable={archivedAt ? undefined : assignable}
        />

        {SETTING_GROUPS.map((group) => (
          <FormCard
            key={group.id}
            id={group.id}
            title={group.title}
            description={group.description}
            bodyClassName=""
          >
            <dl className="divide-y">
              {group.names.map((name) => (
                <div
                  key={name}
                  className="flex items-center justify-between gap-4 px-4 py-4 md:px-6"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <dt className="text-sm font-medium">
                      {SETTING_DISPLAY[name].label}
                    </dt>
                    <dd className="field-help">{SETTING_DISPLAY[name].help}</dd>
                  </div>
                  <dd className="flex shrink-0 items-center gap-2">
                    <span className="w-20 pr-3 text-right text-base font-semibold tabular-nums md:w-24">
                      {detail[name]}
                    </span>
                    <span className="w-7 text-sm text-muted">
                      {SETTING_DISPLAY[name].unit}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
          </FormCard>
        ))}

        <p className="text-right text-xs text-muted tabular-nums">
          마지막 수정 {formatKstDateTime(detail.updatedAt)}
        </p>

        {isAdmin && (
          // 확인을 펼친 채 떠났다가 돌아와도 접힌 상태로 시작합니다.
          <ResetOnLeave>
            <ArchiveCard classId={classId} archived={archivedAt !== null} />
          </ResetOnLeave>
        )}
      </div>
    </div>
  );
}

function ClassDetailSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-5 w-56" />
      </div>
      <div className="flex flex-col gap-6">
        <Skeleton className="h-[180px] rounded-xl" />
        <Skeleton className="h-[226px] rounded-xl" />
        <Skeleton className="h-[226px] rounded-xl" />
      </div>
    </LoadingRegion>
  );
}
