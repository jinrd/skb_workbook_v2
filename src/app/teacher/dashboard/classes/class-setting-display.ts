import { CLASS_SETTING_LIMITS } from "@/lib/class-schemas";

export type SettingName = keyof typeof CLASS_SETTING_LIMITS;

type SettingDisplay = {
  /** 화면 라벨. 단위는 값 옆에 붙이므로 라벨에 넣지 않습니다. */
  label: string;
  unit: string;
  /** 이 값이 무엇을 정하는지 한 줄 */
  help: string;
};

/**
 * 반 설정을 화면에 보여 주는 방법(라벨, 단위, 도움말).
 * 범위와 기본값은 검증 규칙인 CLASS_SETTING_LIMITS에서 읽고, 여기서는 보이는 것만 정합니다.
 */
export const SETTING_DISPLAY: Record<SettingName, SettingDisplay> = {
  preEntryMinutes: {
    label: "입장 허용",
    unit: "분",
    help: "수업 시작 전 입장 가능 시간",
  },
  gracePeriodMinutes: {
    label: "제출 유예",
    unit: "분",
    help: "수업 종료 후 제출 가능 시간",
  },
  maxFilesPerSubmission: {
    label: "제출당 사진",
    unit: "장",
    help: "한 번에 올릴 수 있는 사진 수",
  },
  maxFileSizeMb: {
    label: "사진 1장 용량",
    unit: "MB",
    help: "사진 한 장의 최대 크기",
  },
};

/** 상세 화면과 폼이 같은 순서·같은 묶음 제목을 씁니다. */
export const SETTING_GROUPS: {
  id: string;
  title: string;
  description: string;
  names: SettingName[];
}[] = [
  {
    id: "submit-window",
    title: "제출 시간",
    description: "학생이 실습을 기록하고 제출할 수 있는 시간",
    names: ["preEntryMinutes", "gracePeriodMinutes"],
  },
  {
    id: "photo-limit",
    title: "사진",
    description: "제출 한 번에 올리는 사진의 개수와 크기",
    names: ["maxFilesPerSubmission", "maxFileSizeMb"],
  },
];

/** "0~120분" 같은 허용 범위 문구 */
export function settingRangeText(name: SettingName): string {
  const { min, max } = CLASS_SETTING_LIMITS[name];
  return `${min}~${max}${SETTING_DISPLAY[name].unit}`;
}

type SettingValues = Record<SettingName, number>;

/** 목록 한 줄 요약: "시작 10분 전 · 종료 10분 후" */
export function submitWindowText(values: SettingValues): string {
  return `시작 ${values.preEntryMinutes}분 전 · 종료 ${values.gracePeriodMinutes}분 후`;
}

/** 목록 한 줄 요약: "5장 · 장당 10MB" */
export function photoLimitText(values: SettingValues): string {
  return `${values.maxFilesPerSubmission}장 · 장당 ${values.maxFileSizeMb}MB`;
}
