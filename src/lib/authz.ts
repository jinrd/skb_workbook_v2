import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "./auth";
import { canAccessClass } from "./classes";

import { logger } from "./logger";
import { staffRoleSchema, type StaffRole } from "./roles";

export type StaffSession = {
  userId: string;
  name: string;
  role: StaffRole;
};

/**
 * 현재 요청의 강사, 관리자 세션, 로그인하지 않았거나 역할이 이상하면 null 입니다.
 * cache: 한 번의 화면 렌더링 안에서 여러 번 불러도 세션은 한 번만 조회합니다.
 */
export const getStaffSession = cache(async (): Promise<StaffSession | null> => {
  const result = await auth().api.getSession({ headers: await headers() });
  if (!result) return null;

  const role = staffRoleSchema.safeParse(result.user.role);

  if (!role.success) {
    logger.warn(
      { userId: result.user.id },
      "알 수 없는 역할의 세션을 거부했습니다.",
    );

    return null;
  }

  return { userId: result.user.id, name: result.user.name, role: role.data };
});

/** 로그인한 강사, 관리자만 통과합니다. 아니면 로그인 화면으로 보냅니다. */
export async function requireStaff(): Promise<StaffSession> {
  const session = await getStaffSession();
  if (!session) redirect("/teacher/login");
  return session;
}

/**
 * 관리자(원장)만 통과합니다.
 * 강사에게는 404를 보여줘서 관리자 화면이 있다는 것도 알리지 않습니다.
 */
export async function requireAdmin(): Promise<StaffSession> {
  const session = await requireStaff();
  if (session.role !== "admin") notFound();
  return session;
}

/**
 * 이 반에 접근할 수 있는 강사, 관리자만 통과합니다.
 * 반이 없을 때와 담당 반이 아닐 때 모두 404입니다. 둘을 구분하면
 * 다른 반 id가 존재하는지 알려주게 되기 때문입니다.
 */
export async function requireClassAccess(
  classId: string,
): Promise<StaffSession> {
  const session = await requireStaff();
  if (!(await canAccessClass(session, classId))) notFound();
  return session;
}
