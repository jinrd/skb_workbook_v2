import { z } from "zod";
import { summarizeSlots } from "@/lib/schedule";
import {
  SETTING_DISPLAY,
  type SettingName,
} from "../classes/class-setting-display";

/** 화면에 그릴 한 기록: 무엇을 했는지 한 문장 + (있으면) 바뀐 칸이나 대상 줄 */
export type AuditLine =
  | { kind: "change"; label: string; from: string; to: string }
  | { kind: "text"; label: string; text: string };

export type AuditDescription = { title: string; lines: AuditLine[] };

const UNKNOWN: AuditDescription = { title: "알 수 없는 기록", lines: [] };

/** 반 칸 이름 → 화면 라벨. 설정 칸은 반 화면과 같은 라벨을 씁니다. */
const FIELD_LABELS: Record<string, string> = {
  name: "반 이름",
  description: "설명",
  ...Object.fromEntries(
    Object.entries(SETTING_DISPLAY).map(([key, value]) => [key, value.label]),
  ),
};

/** 값 하나를 화면 문구로. 설정 칸은 단위를 붙이고, 빈 값은 "없음"입니다. */
function formatValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "없음";
  const unit =
    field in SETTING_DISPLAY ? SETTING_DISPLAY[field as SettingName].unit : "";
  return `${String(value)}${unit}`;
}

// jsonb는 오래된 기록이나 손으로 고친 기록일 수 있어 모양을 확인합니다.
const updateDetails = z.object({
  changes: z.record(z.string(), z.object({ from: z.unknown(), to: z.unknown() })),
});
const teacherDetails = z.object({ teacherName: z.string() });
const slotDetails = z.object({
  slots: z
    .array(
      z.object({
        weekday: z.number().int().min(0).max(6),
        startMinute: z.number().int(),
        endMinute: z.number().int(),
      }),
    )
    .min(1),
});
const studentDetails = z.object({
  studentId: z.string(),
  newStudent: z.boolean().optional(),
});
const taskDetails = z.object({ name: z.string() });
const taskRenameDetails = z.object({ from: z.string(), to: z.string() });
const TASK_TITLES = {
  "class.task.add": "연습 과제를 추가했습니다",
  "class.task.hide": "연습 과제를 숨겼습니다",
  "class.task.unhide": "숨긴 연습 과제를 다시 썼습니다",
} as const;
const staffDetails = z.object({
  teacherName: z.string(),
  username: z.string().optional(),
});

const STAFF_TITLES = {
  "staff.create": "강사 계정을 만들었습니다",
  "staff.suspend": "강사 계정을 정지했습니다",
  "staff.unsuspend": "강사 계정 정지를 풀었습니다",
  "staff.password.reset": "강사 비밀번호를 다시 정했습니다",
} as const;

const cleanupDetails = z.object({
  year: z.number().int(),
  submissions: z.number().int(),
  memos: z.number().int(),
  photos: z.number().int(),
  backupFile: z.string(),
});

/** 모든 반이 대상인 자동 작업 기록인지. 변경 기록의 "반" 열에 "전체 반"으로 보입니다. */
export function isAllClassesAction(action: string): boolean {
  return action.startsWith("submission.") || action.startsWith("attendance.");
}

/** 반과 무관한 계정 기록인지. 변경 기록의 "반" 열에 반 이름 대신 "강사 계정"으로 보입니다. */
export function isStaffAction(action: string): boolean {
  return action.startsWith("staff.");
}

/** 학생 단위 기록(반과 무관)인지. 보호자 링크 발급·폐기. 변경 기록의 "반" 열에 "학생 단위"로 보입니다. */
export function isStudentLevelAction(action: string): boolean {
  return action.startsWith("guardian.");
}

/** 업데이트 게시판 기록인지. 변경 기록의 "반" 열에 "업데이트 게시판"으로 보입니다. */
export function isUpdateAction(action: string): boolean {
  return action.startsWith("update.");
}

/** 감사 로그 한 줄을 화면 문구로 바꿉니다. 모르는 종류나 모양이면 "알 수 없는 기록"입니다. */
export function describeAuditEntry(
  action: string,
  details: unknown,
  /** 학생 기록에 보여 줄 지금 이름(details에는 id만 있음) */
  context: { studentName?: string | null } = {},
): AuditDescription {
  switch (action) {
    case "class.create":
      return { title: "반을 만들었습니다", lines: [] };

    case "class.archive":
      return { title: "반을 보관했습니다", lines: [] };

    case "class.join.regenerate":
      return { title: "반 QR을 새로 만들었습니다", lines: [] };
    case "class.unarchive":
      return { title: "반 보관을 해제했습니다", lines: [] };

    case "class.update": {
      const parsed = updateDetails.safeParse(details);
      if (!parsed.success) return UNKNOWN;
      const lines: AuditLine[] = Object.entries(parsed.data.changes).map(
        ([field, change]) => ({
          kind: "change",
          label: FIELD_LABELS[field] ?? field,
          from: formatValue(field, change.from),
          to: formatValue(field, change.to),
        }),
      );
      return { title: "반 정보를 고쳤습니다", lines };
    }

    case "class.teacher.assign":
    case "class.teacher.remove": {
      const parsed = teacherDetails.safeParse(details);
      if (!parsed.success) return UNKNOWN;
      return {
        title:
          action === "class.teacher.assign"
            ? "담당 강사를 지정했습니다"
            : "담당 강사를 해제했습니다",
        lines: [
          {
            kind: "text",
            label: "강사",
            text: parsed.data.teacherName || "이름 없음",
          },
        ],
      };
    }

    case "class.schedule.add":
    case "class.schedule.remove": {
      const parsed = slotDetails.safeParse(details);
      if (!parsed.success) return UNKNOWN;
      return {
        title:
          action === "class.schedule.add"
            ? "시간표를 추가했습니다"
            : "시간표에서 지웠습니다",
        lines: [
          { kind: "text", label: "시간", text: summarizeSlots(parsed.data.slots) },
        ],
      };
    }

    case "class.student.add":
    case "class.student.remove":
    case "class.student.pin.reset": {
      const parsed = studentDetails.safeParse(details);
      if (!parsed.success) return UNKNOWN;
      const title =
        action === "class.student.add"
          ? parsed.data.newStudent
            ? "새 학생을 등록했습니다"
            : "학생을 반에 넣었습니다"
          : action === "class.student.remove"
            ? "학생을 반에서 뺐습니다"
            : "학생 PIN을 다시 정했습니다";
      return {
        title,
        lines: [
          { kind: "text", label: "학생", text: context.studentName || "알 수 없는 학생" },
        ],
      };
    }

    case "guardian.link.issue":
    case "guardian.link.revoke": {
      const parsed = z.object({ studentId: z.string() }).safeParse(details);
      if (!parsed.success) return UNKNOWN;
      return {
        title:
          action === "guardian.link.issue"
            ? "보호자 조회 링크를 발급했습니다"
            : "보호자 조회 링크를 폐기했습니다",
        lines: [{ kind: "text", label: "학생", text: context.studentName || "알 수 없는 학생" }],
      };
    }

    case "update.create":
    case "update.edit": {
      const parsed = z.object({ title: z.string() }).safeParse(details);
      if (!parsed.success) return UNKNOWN;
      return {
        title:
          action === "update.create"
            ? "업데이트 글을 썼습니다"
            : "업데이트 글을 고쳤습니다",
        lines: [{ kind: "text", label: "제목", text: parsed.data.title }],
      };
    }

    case "class.task.add":
    case "class.task.hide":
    case "class.task.unhide": {
      const parsed = taskDetails.safeParse(details);
      if (!parsed.success) return UNKNOWN;
      return {
        title: TASK_TITLES[action],
        lines: [{ kind: "text", label: "과제", text: parsed.data.name }],
      };
    }

    case "class.task.rename": {
      const parsed = taskRenameDetails.safeParse(details);
      if (!parsed.success) return UNKNOWN;
      return {
        title: "연습 과제 이름을 바꿨습니다",
        lines: [
          { kind: "change", label: "과제 이름", from: parsed.data.from, to: parsed.data.to },
        ],
      };
    }

    case "staff.create":
    case "staff.suspend":
    case "staff.unsuspend":
    case "staff.password.reset": {
      const parsed = staffDetails.safeParse(details);
      if (!parsed.success) return UNKNOWN;
      const lines: AuditLine[] = [
        {
          kind: "text",
          label: "강사",
          text: parsed.data.teacherName || "이름 없음",
        },
      ];
      if (parsed.data.username) {
        lines.push({ kind: "text", label: "아이디", text: parsed.data.username });
      }
      return { title: STAFF_TITLES[action], lines };
    }

    case "submission.cleanup": {
      const parsed = cleanupDetails.safeParse(details);
      if (!parsed.success) return UNKNOWN;
      const d = parsed.data;
      return {
        title: `${d.year}년 제출 기록의 메모·사진을 정리했습니다`,
        lines: [
          { kind: "text", label: "대상 제출", text: `${d.submissions}건(날짜·과제·완성 시간은 남김)` },
          { kind: "text", label: "지운 것", text: `메모 ${d.memos}건, 사진 ${d.photos}장` },
          { kind: "text", label: "백업 파일", text: d.backupFile },
        ],
      };
    }

    case "attendance.cleanup": {
      const parsed = z
        .object({ year: z.number().int(), month: z.number().int(), attendances: z.number().int(), backupFile: z.string() })
        .safeParse(details);
      if (!parsed.success) return UNKNOWN;
      const d = parsed.data;
      return {
        title: `${d.year}년 ${d.month}월 출석 기록을 정리했습니다`,
        lines: [
          { kind: "text", label: "지운 출석", text: `${d.attendances}건(1년 보관이 지남)` },
          { kind: "text", label: "백업 파일", text: d.backupFile },
        ],
      };
    }

    default:
      return UNKNOWN;
  }
}
