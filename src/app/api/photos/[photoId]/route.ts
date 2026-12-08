import type { NextRequest } from "next/server";
import { z } from "zod";
import { readAttachment } from "@/lib/attachment-store";
import { getStaffSession } from "@/lib/authz";
import { canAccessClass } from "@/lib/classes";
import { logger } from "@/lib/logger";
import { kstDateText } from "@/lib/record-filters";
import { getPhotoForAccess } from "@/lib/submission-records";
import { getStudentSession } from "@/lib/student-session";

/**
 * 제출 사진을 내려줍니다. 사진은 웹에 공개하지 않고 이 경로로만 나갑니다(permissions.md).
 * - 관리자·강사: 그 반을 볼 수 있어야 합니다(담당 반, 보관된 반 포함).
 * - 학생: 본인 사진만.
 * 권한이 없거나 사진이 없으면 똑같이 404입니다(있는지조차 알려 주지 않음).
 * ?size=thumb 이면 목록용 썸네일(없으면 원본), ?download=1 이면 내려받기 이름을 붙입니다.
 */

const idSchema = z.uuid();

export async function GET(request: NextRequest, ctx: RouteContext<"/api/photos/[photoId]">) {
  const { photoId } = await ctx.params;
  if (!idSchema.safeParse(photoId).success) return notFound();

  const photo = await getPhotoForAccess(photoId);
  if (!photo) return notFound();

  const staff = await getStaffSession();
  let allowed = staff !== null && (await canAccessClass(staff, photo.classId));
  if (!allowed) {
    const student = await getStudentSession();
    allowed = student !== null && student.studentId === photo.studentId;
  }
  if (!allowed) return notFound();

  const thumb = request.nextUrl.searchParams.get("size") === "thumb";
  const relativePath = thumb && photo.thumbPath ? photo.thumbPath : photo.storagePath;
  const bytes = await readAttachment(relativePath);
  if (!bytes) {
    // DB에는 있는데 파일이 없습니다(저장소 연결 끊김, 수동 삭제 등). 경로·id만 남깁니다.
    logger.error({ photoId, relativePath }, "제출 사진 파일을 찾지 못했습니다.");
    return notFound();
  }

  const headers = new Headers({
    "Content-Type": "image/jpeg",
    "Content-Length": String(bytes.byteLength),
    // 로그인한 사람의 브라우저에만 잠시 둡니다(공유 캐시 금지).
    "Cache-Control": "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  });
  if (request.nextUrl.searchParams.get("download") === "1") {
    const name = `${kstDateText(photo.submittedAt)}_${photo.studentName}_${photo.taskName}_${photo.position}.jpg`;
    const safe = name.replace(/[\\/:*?"<>|\r\n]/g, "_");
    headers.set(
      "Content-Disposition",
      `attachment; filename="photo-${photo.position}.jpg"; filename*=UTF-8''${encodeURIComponent(safe)}`,
    );
  }
  return new Response(bytes, { headers });
}

function notFound() {
  return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
}
