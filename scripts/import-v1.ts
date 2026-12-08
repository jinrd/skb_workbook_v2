/**
 * v1(skb_workbook) 데이터를 v2로 옮깁니다(관리 작업용, 운영자가 백업한 뒤 손으로 실행).
 *
 * 사용법(서버, tools 컨테이너):
 *   docker compose -f docker-compose.prod.yml run --rm -v /srv/apps/skb_workbook/.env:/v1.env:ro tools \
 *     pnpm exec tsx scripts/import-v1.ts [--apply] [--no-photos] [--v1-env /v1.env] \
 *       [--teacher-match <강사아이디>=<반 이름에 들어 있는 글자>]... [--default-teacher <강사아이디>]
 * - 담당 반: v1은 모든 반이 관리자 소유라 강사 연결이 없습니다. 반 이름에 글자가 들어 있으면 그 강사(--teacher-match),
 *   어느 쪽에도 안 맞으면 기본 강사(--default-teacher)를 담당으로 연결합니다. 관리자는 모든 반을 보므로 연결하지 않습니다.
 *
 * - 기본은 "미리보기"입니다. 실제와 같은 순서로 v2에 넣어 보고 마지막에 되돌립니다(ROLLBACK).
 *   그래서 제약 위반이나 충돌도 미리 드러나고, 아무것도 남지 않습니다.
 * - --apply 를 주면 v2에 확정(COMMIT)하고, 이어서 사진을 Google Drive에서 받아 NAS에 저장합니다.
 * - v1 DB는 읽기 전용 트랜잭션으로만 엽니다. v1에는 아무것도 쓰지 않습니다.
 * - 같은 값으로 몇 번을 다시 돌려도 안전합니다(ID는 v1 ID에서 정해지고, 이미 있으면 건너뜁니다).
 *   도메인 전환 직전에 v1을 멈추고 한 번 더 돌려 마지막 변경을 따라잡습니다.
 * - 개인정보(이름, 메모)와 비밀값은 로그와 보고서에 남기지 않습니다. ID와 건수만 남깁니다.
 *
 * 필요한 환경 변수: DATABASE_URL(v2), V1_DATABASE_URL(v1, 읽기 전용 계정), ATTACHMENT_DIR, BACKUP_DIR(보고서)
 * Google 접근 값(GOOGLE_OAUTH_*)은 --v1-env 파일에서만 읽습니다.
 */
import { createHash } from "node:crypto";
import { mkdir, rename, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseEnv } from "node:util";
import { Pool, type PoolClient } from "pg";
import { readJpegSize } from "../src/lib/jpeg";
import { UPDATE_TARGETS, UPDATE_TYPES } from "../src/lib/update-schemas";

// ---------- 공통 도구 ----------

/** v1 ID(cuid)에서 항상 같은 UUID(v5 형식)를 만듭니다. v2 일부 경로가 UUID 형식을 요구합니다. */
function uuidFor(v1Id: string): string {
  const h = createHash("sha1").update(`skb-v1:${v1Id}`).digest();
  h[6] = (h[6]! & 0x0f) | 0x50;
  h[8] = (h[8]! & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`;
}

const q = (name: string) => `"${name}"`;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const KST_MS = 9 * 60 * 60 * 1000;

function kstParts(d: Date): { year: number; month: number; dateText: string } {
  const k = new Date(d.getTime() + KST_MS);
  const year = k.getUTCFullYear();
  const month = k.getUTCMonth() + 1;
  const day = k.getUTCDate();
  return {
    year,
    month,
    dateText: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
  };
}

function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h! * 60 + m!;
}

/** v1의 timestamp(UTC로 저장된 시각, 시간대 없음)를 시각(timestamptz)으로 읽는 SQL 조각. */
const ts = (column: string, alias = column) => `("${column}"::timestamp AT TIME ZONE 'UTC') AS "${alias}"`;

async function insertMany(
  client: PoolClient,
  table: string,
  columns: string[],
  rows: unknown[][],
): Promise<number> {
  let inserted = 0;
  const perChunk = Math.max(1, Math.floor(30000 / columns.length));
  for (let i = 0; i < rows.length; i += perChunk) {
    const params: unknown[] = [];
    const tuples = rows.slice(i, i + perChunk).map(
      (row) =>
        `(${row
          .map((value) => {
            params.push(value);
            return `$${params.length}`;
          })
          .join(",")})`,
    );
    const res = await client.query(
      `INSERT INTO ${q(table)} (${columns.map(q).join(",")}) VALUES ${tuples.join(",")} ON CONFLICT DO NOTHING`,
      params,
    );
    inserted += res.rowCount ?? 0;
  }
  return inserted;
}

// ---------- v1 행 모양 ----------

type V1Teacher = { id: string; loginId: string; name: string; passwordHash: string; role: "ADMIN" | "TEACHER"; createdAt: Date; updatedAt: Date };
type V1Class = { id: string; name: string; description: string | null; joinToken: string; isActive: boolean; teacherId: string; createdAt: Date; updatedAt: Date };
type V1Setting = { classId: string; preEntryMinutes: number; gracePeriodMinutes: number; maxFilesPerSub: number; maxFileSizeMB: number };
type V1Schedule = { id: string; classId: string; dayOfWeek: number; startTime: string; endTime: string; createdAt: Date };
type V1Student = { id: string; name: string; pinHash: string; createdAt: Date; updatedAt: Date };
type V1Enrollment = { classId: string; studentId: string; enrolledAt: Date; droppedAt: Date | null };
type V1Goal = { id: string; classId: string; name: string; isActive: boolean; createdAt: Date; updatedAt: Date };
type V1Session = { id: string; classId: string; scheduledStartTime: Date; scheduledEndTime: Date; actualAllowedEnd: Date };
type V1Attendance = { id: string; classId: string; classSessionId: string; studentId: string; entryAt: Date; exitAt: Date | null; exitSource: "MANUAL" | "AUTO_SESSION_END" | null; createdAt: Date };
type V1Submission = { id: string; classId: string; classSessionId: string; studentId: string; practiceGoalId: string; durationSeconds: number; memo: string | null; submittedAt: Date };
type V1File = { id: string; submissionId: string; googleFileId: string; fileSize: number; mimeType: string | null; createdAt: Date };
type V1Parent = { studentId: string; tokenHash: string; isActive: boolean; createdAt: Date; updatedAt: Date; lastAccessedAt: Date | null };
type V1Post = { id: string; title: string; content: string; changeType: string; version: string | null; target: string | null; publishedAt: Date; createdAt: Date; updatedAt: Date; authorId: string };
type V1Read = { teacherId: string; lastReadAt: Date };

// ---------- 보고서 ----------

type Report = {
  mode: "preview" | "apply";
  startedAt: string;
  counts: Record<string, { planned: number; inserted: number }>;
  skipped: Record<string, string[]>;
  notes: string[];
  photos?: { planned: number; saved: number; alreadyThere: number; failed: string[] };
};

function skip(report: Report, reason: string, id: string) {
  (report.skipped[reason] ??= []).push(id);
}

// ---------- Google Drive (googleapis 없이 fetch만 사용) ----------

function driveClient(v1Env: Record<string, string | undefined>) {
  const clientId = v1Env.GOOGLE_OAUTH_CLIENT_ID;
  const clientSecret = v1Env.GOOGLE_OAUTH_CLIENT_SECRET;
  const refreshToken = v1Env.GOOGLE_OAUTH_REFRESH_TOKEN;
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error("v1 .env에 GOOGLE_OAUTH_CLIENT_ID / CLIENT_SECRET / REFRESH_TOKEN 이 없습니다.");
  }
  let token = "";
  let expiresAt = 0;

  async function accessToken(): Promise<string> {
    if (token && Date.now() < expiresAt) return token;
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId!,
        client_secret: clientSecret!,
        refresh_token: refreshToken!,
        grant_type: "refresh_token",
      }),
    });
    // 응답 본문에는 비밀이 없지만, 습관적으로 상태 코드만 남깁니다.
    if (!res.ok) throw new Error(`Google 토큰 갱신 실패 (HTTP ${res.status})`);
    const body = (await res.json()) as { access_token: string; expires_in: number };
    token = body.access_token;
    expiresAt = Date.now() + (body.expires_in - 120) * 1000;
    return token;
  }

  async function get(url: string): Promise<Response> {
    for (let attempt = 1; ; attempt++) {
      try {
        const res = await fetch(url, { headers: { authorization: `Bearer ${await accessToken()}` } });
        if (res.status === 401) expiresAt = 0; // 토큰이 만료됐으면 다음 시도에서 새로 받습니다.
        if (res.ok || attempt >= 3 || (res.status >= 400 && res.status < 500 && res.status !== 401 && res.status !== 429)) {
          return res;
        }
      } catch (error) {
        if (attempt >= 3) throw error;
      }
      await new Promise((r) => setTimeout(r, attempt * 1500));
    }
  }

  return {
    async check(fileId: string): Promise<string> {
      const res = await get(`https://www.googleapis.com/drive/v3/files/${fileId}?fields=id,size,mimeType,trashed&supportsAllDrives=true`);
      return res.ok ? "정상" : `HTTP ${res.status}`;
    },
    async download(fileId: string): Promise<Uint8Array> {
      const res = await get(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return new Uint8Array(await res.arrayBuffer());
    },
  };
}

// ---------- 본체 ----------

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const withPhotos = !args.includes("--no-photos");
  const v1EnvPath = args.includes("--v1-env") ? args[args.indexOf("--v1-env") + 1]! : "/v1.env";
  const argValues = (name: string) => args.flatMap((a, i) => (a === name && args[i + 1] ? [args[i + 1]!] : []));
  const defaultTeacherLogin = argValues("--default-teacher")[0];
  const teacherMatches = argValues("--teacher-match").map((v) => {
    const at = v.indexOf("=");
    if (at < 1 || at === v.length - 1) throw new Error(`--teacher-match 형식이 잘못되었습니다: ${v} (강사아이디=글자)`);
    return { login: v.slice(0, at), keyword: v.slice(at + 1) };
  });

  const v2Url = process.env.DATABASE_URL;
  const v1Url = process.env.V1_DATABASE_URL;
  if (!v2Url || !v1Url) throw new Error("DATABASE_URL 과 V1_DATABASE_URL 이 필요합니다.");
  const attachmentDir = process.env.ATTACHMENT_DIR;
  if (apply && withPhotos && !attachmentDir) throw new Error("사진을 저장하려면 ATTACHMENT_DIR 이 필요합니다.");

  const report: Report = { mode: apply ? "apply" : "preview", startedAt: new Date().toISOString(), counts: {}, skipped: {}, notes: [] };
  const now = new Date();

  const v1Pool = new Pool({ connectionString: v1Url, max: 1 });
  const v2Pool = new Pool({ connectionString: v2Url, max: 2 });
  const v1 = await v1Pool.connect();
  try {
    // v1: 한 시점의 일관된 모습을 읽기 전용으로 봅니다.
    await v1.query("BEGIN READ ONLY ISOLATION LEVEL REPEATABLE READ");
    const read = async <T>(sql: string): Promise<T[]> => (await v1.query(sql)).rows as T[];

    const teachers = await read<V1Teacher>(`SELECT id, "loginId", name, "passwordHash", role::text AS role, ${ts("createdAt")}, ${ts("updatedAt")} FROM teachers ORDER BY "createdAt"`);
    const classes = await read<V1Class>(`SELECT id, name, description, "joinToken", "isActive", "teacherId", ${ts("createdAt")}, ${ts("updatedAt")} FROM classes ORDER BY "createdAt"`);
    const settings = await read<V1Setting>(`SELECT DISTINCT ON ("classId") "classId", "preEntryMinutes", "gracePeriodMinutes", "maxFilesPerSub", "maxFileSizeMB" FROM class_setting_versions ORDER BY "classId", version DESC`);
    const schedules = await read<V1Schedule>(`SELECT id, "classId", "dayOfWeek", "startTime", "endTime", ${ts("createdAt")} FROM class_schedules`);
    const students = await read<V1Student>(`SELECT id, name, "pinHash", ${ts("createdAt")}, ${ts("updatedAt")} FROM students ORDER BY "createdAt"`);
    const enrollments = await read<V1Enrollment>(`SELECT "classId", "studentId", ${ts("enrolledAt")}, ${ts("droppedAt")} FROM enrollments`);
    const goals = await read<V1Goal>(`SELECT id, "classId", name, "isActive", ${ts("createdAt")}, ${ts("updatedAt")} FROM practice_goals ORDER BY "createdAt", id`);
    const sessions = await read<V1Session>(`SELECT id, "classId", ${ts("scheduledStartTime")}, ${ts("scheduledEndTime")}, ${ts("actualAllowedEnd")} FROM class_sessions`);
    const attendances = await read<V1Attendance>(`SELECT id, "classId", "classSessionId", "studentId", ${ts("entryAt")}, ${ts("exitAt")}, "exitSource"::text AS "exitSource", ${ts("createdAt")} FROM student_attendances`);
    const submissions = await read<V1Submission>(`SELECT id, "classId", "classSessionId", "studentId", "practiceGoalId", "durationSeconds", memo, ${ts("submittedAt")} FROM submissions ORDER BY "submittedAt"`);
    const files = await read<V1File>(`SELECT id, "submissionId", "googleFileId", "fileSize", "mimeType", ${ts("createdAt")} FROM submission_files WHERE NOT "isDeleted" ORDER BY "createdAt", id`);
    const parents = await read<V1Parent>(`SELECT "studentId", "tokenHash", "isActive", ${ts("createdAt")}, ${ts("updatedAt")}, ${ts("lastAccessedAt")} FROM parent_accesses`);
    const posts = await read<V1Post>(`SELECT id, title, content, "changeType", version, target, ${ts("publishedAt")}, ${ts("createdAt")}, ${ts("updatedAt")}, "authorId" FROM update_posts ORDER BY "publishedAt"`);
    const reads = await read<V1Read>(`SELECT "teacherId", max(("readAt"::timestamp AT TIME ZONE 'UTC')) AS "lastReadAt" FROM update_post_reads GROUP BY "teacherId"`);
    await v1.query("ROLLBACK");

    // v1 시각이 UTC로 저장됐다는 가정을 눈으로 확인할 수 있게 KST로 한 번 찍습니다.
    const lastSubmission = submissions.at(-1)?.submittedAt;
    if (lastSubmission) report.notes.push(`가장 최근 제출(KST): ${lastSubmission.toLocaleString("sv-SE", { timeZone: "Asia/Seoul" })}`);

    // ---------- 변환 ----------
    // 아이디가 v2 규칙(영문·숫자·_·. 3~30자)에 맞는 계정만 옮깁니다(관리자 포함). 안 맞는 계정은 v2에서 따로 만든 계정을 씁니다.
    const loginOk = (id: string) => /^[a-zA-Z0-9_.]{3,30}$/.test(id);
    const importedTeachers = teachers.filter((t) => loginOk(t.loginId));
    const teacherIds = new Set(importedTeachers.map((t) => t.id));
    for (const t of teachers) if (!loginOk(t.loginId)) skip(report, "계정: 아이디가 v2 규칙에 맞지 않아 이전 안 함", t.id);
    const teacherByLogin = new Map(importedTeachers.filter((t) => t.role === "TEACHER").map((t) => [t.loginId, t]));
    for (const login of [defaultTeacherLogin, ...teacherMatches.map((m) => m.login)]) {
      if (login && !teacherByLogin.has(login)) throw new Error(`담당 반에 쓸 강사 아이디가 v1 강사(TEACHER) 목록에 없습니다: ${login}`);
    }

    const classIds = new Set(classes.map((c) => c.id));
    const studentIds = new Set(students.map((s) => s.id));
    const settingOf = new Map(settings.map((s) => [s.classId, s]));
    const sessionOf = new Map(sessions.map((s) => [s.id, s]));

    const classRows = classes.map((c) => {
      const s = settingOf.get(c.id);
      if (s && (s.preEntryMinutes > 120 || s.gracePeriodMinutes > 120 || s.maxFilesPerSub > 20 || s.maxFileSizeMB > 50 || s.maxFilesPerSub < 1 || s.maxFileSizeMB < 1)) {
        report.notes.push(`반 ${c.id}: 설정이 v2 허용 범위를 벗어나 범위 안으로 조정했습니다.`);
      }
      return [
        uuidFor(c.id), c.name, c.description, c.joinToken, c.isActive ? null : c.updatedAt, c.createdAt, c.updatedAt,
        clamp(s?.preEntryMinutes ?? 10, 0, 120), clamp(s?.gracePeriodMinutes ?? 10, 0, 120),
        clamp(s?.maxFilesPerSub ?? 5, 1, 20), clamp(s?.maxFileSizeMB ?? 10, 1, 50),
      ];
    });
    // 담당 강사: v1 소유자가 강사면 그대로, 관리자면 반 이름 규칙으로 정합니다(관리자는 연결하지 않음).
    const ownerOf = new Map(teachers.map((t) => [t.id, t]));
    const assignedCount = new Map<string, number>();
    const classTeacherRows: unknown[][] = [];
    for (const c of classes) {
      const owner = ownerOf.get(c.teacherId);
      let teacher = owner && owner.role === "TEACHER" && teacherIds.has(owner.id) ? owner : undefined;
      if (!teacher) {
        const match = teacherMatches.find((m) => c.name.includes(m.keyword));
        const login = match?.login ?? defaultTeacherLogin;
        teacher = login ? teacherByLogin.get(login) : undefined;
      }
      if (!teacher) { report.notes.push(`반 ${c.id}(${c.name}): 담당 강사 없음`); continue; }
      classTeacherRows.push([uuidFor(c.id), uuidFor(teacher.id)]);
      assignedCount.set(teacher.loginId, (assignedCount.get(teacher.loginId) ?? 0) + 1);
      report.notes.push(`담당: ${c.name} → ${teacher.loginId}`);
    }

    const scheduleRows = schedules.filter((s) => classIds.has(s.classId)).map((s) => [uuidFor(s.id), uuidFor(s.classId), s.dayOfWeek, minutesOf(s.startTime), minutesOf(s.endTime), s.createdAt]);

    const enrollRows = enrollments.filter((e) => classIds.has(e.classId) && studentIds.has(e.studentId)).map((e) => [uuidFor(e.classId), uuidFor(e.studentId), e.enrolledAt, e.droppedAt]);

    const sortCounter = new Map<string, number>();
    const taskRows = goals.filter((g) => classIds.has(g.classId)).map((g) => {
      const n = (sortCounter.get(g.classId) ?? 0) + 1;
      sortCounter.set(g.classId, n);
      return [uuidFor(g.id), uuidFor(g.classId), g.name, n, g.isActive ? null : g.updatedAt, g.createdAt, g.updatedAt];
    });
    const goalIds = new Set(goals.map((g) => g.id));

    const attendanceRows: unknown[][] = [];
    for (const a of attendances) {
      const s = sessionOf.get(a.classSessionId);
      if (!s || !classIds.has(a.classId) || !studentIds.has(a.studentId)) { skip(report, "출석: 회차·반·학생을 찾지 못함", a.id); continue; }
      const closesAt = new Date(Math.max(s.actualAllowedEnd.getTime(), s.scheduledEndTime.getTime()));
      let exitAt = a.exitAt;
      let exitSource: string | null = a.exitSource === "AUTO_SESSION_END" ? "auto" : a.exitSource === "MANUAL" ? "manual" : null;
      if (exitAt && !exitSource) exitSource = "manual";
      if (!exitAt) {
        exitSource = null;
        // 이미 끝난 수업인데 퇴실이 비어 있으면 v2 규칙처럼 제출 마감 시각에 자동 퇴실로 닫습니다.
        if (closesAt.getTime() <= now.getTime()) { exitAt = closesAt; exitSource = "auto"; }
      }
      attendanceRows.push([uuidFor(a.id), uuidFor(a.classId), uuidFor(a.studentId), s.scheduledStartTime, s.scheduledEndTime, closesAt, a.entryAt, exitAt, exitSource, a.createdAt]);
    }

    const submissionRows: unknown[][] = [];
    const importedSubmissions = new Map<string, V1Submission>();
    for (const s of submissions) {
      const session = sessionOf.get(s.classSessionId);
      if (s.durationSeconds < 1 || s.durationSeconds > 43200) { skip(report, "제출: 완성 시간이 1~43200초 밖(사용자 결정으로 이전 안 함)", s.id); continue; }
      if (s.memo && s.memo.length > 500) { skip(report, "제출: 메모 500자 초과", s.id); continue; }
      if (!session || !classIds.has(s.classId) || !studentIds.has(s.studentId) || !goalIds.has(s.practiceGoalId)) { skip(report, "제출: 회차·반·학생·과제를 찾지 못함", s.id); continue; }
      importedSubmissions.set(s.id, s);
      submissionRows.push([uuidFor(s.id), uuidFor(s.classId), uuidFor(s.studentId), uuidFor(s.practiceGoalId), session.scheduledStartTime, s.durationSeconds, s.memo, s.submittedAt]);
    }

    const guardianRows = parents.filter((p) => studentIds.has(p.studentId)).map((p) => [uuidFor(`guardian:${p.studentId}`), uuidFor(p.studentId), p.tokenHash, p.createdAt, p.isActive ? null : p.updatedAt, p.lastAccessedAt]);

    const typeByLabel = new Map<string, string>(Object.entries(UPDATE_TYPES).map(([key, label]) => [label, key]));
    const targetByLabel = new Map<string, string>(Object.entries(UPDATE_TARGETS).map(([key, label]) => [label, key]));
    const updateRows: unknown[][] = [];
    for (const p of posts) {
      const type = typeByLabel.get(p.changeType);
      if (!type) { skip(report, "업데이트 글: 변경 유형을 v2 목록에서 찾지 못함", p.id); continue; }
      const target = p.target ? (targetByLabel.get(p.target) ?? null) : null;
      if (p.target && !target) report.notes.push(`업데이트 글 ${p.id}: 대상 페이지 "${p.target}"가 v2 목록에 없어 비웠습니다.`);
      updateRows.push([uuidFor(p.id), p.title, p.content, type, p.version, kstParts(p.publishedAt).dateText, target, teacherIds.has(p.authorId) ? uuidFor(p.authorId) : null, p.createdAt, p.updatedAt]);
    }
    const readRows = reads.filter((r) => teacherIds.has(r.teacherId)).map((r) => [uuidFor(r.teacherId), r.lastReadAt]);

    // ---------- v2에 넣기 (미리보기는 마지막에 되돌림) ----------
    const v2 = await v2Pool.connect();
    const count = (name: string, planned: number, inserted: number) => { report.counts[name] = { planned, inserted }; };
    try {
      await v2.query("BEGIN");

      // 아이디·이메일이 v2의 다른 계정과 겹치면 미리 멈춥니다(조용히 건너뛰면 비밀번호 행이 어긋납니다).
      const clash = await v2.query(
        `SELECT username FROM "user" WHERE (username = ANY($1) OR email = ANY($2)) AND id <> ALL($3)`,
        [importedTeachers.map((t) => t.loginId), importedTeachers.map((t) => `${t.loginId.toLowerCase()}@skb.local`), importedTeachers.map((t) => uuidFor(t.id))],
      );
      if (clash.rows.length > 0) throw new Error(`v2에 이미 있는 강사 아이디와 겹칩니다(${clash.rows.length}건). 이전 전에 정리하세요.`);

      count("강사 계정", importedTeachers.length, await insertMany(v2, "user", ["id", "name", "email", "username", "role", "createdAt", "updatedAt"],
        importedTeachers.map((t) => [uuidFor(t.id), t.name, `${t.loginId.toLowerCase()}@skb.local`, t.loginId, t.role === "ADMIN" ? "admin" : "user", t.createdAt, t.updatedAt])));
      await insertMany(v2, "account", ["id", "accountId", "providerId", "userId", "password", "createdAt", "updatedAt"],
        importedTeachers.map((t) => [`v1:${uuidFor(t.id)}`, uuidFor(t.id), "credential", uuidFor(t.id), t.passwordHash, t.createdAt, t.updatedAt]));
      count("반", classRows.length, await insertMany(v2, "classes", ["id", "name", "description", "joinToken", "archivedAt", "createdAt", "updatedAt", "preEntryMinutes", "gracePeriodMinutes", "maxFilesPerSubmission", "maxFileSizeMb"], classRows));
      count("반-강사", classTeacherRows.length, await insertMany(v2, "class_teachers", ["classId", "userId"], classTeacherRows));
      count("시간표", scheduleRows.length, await insertMany(v2, "class_schedules", ["id", "classId", "weekday", "startMinute", "endMinute", "createdAt"], scheduleRows));
      count("학생", students.length, await insertMany(v2, "students", ["id", "name", "pinHash", "createdAt", "updatedAt"],
        students.map((s) => [uuidFor(s.id), s.name, s.pinHash, s.createdAt, s.updatedAt])));
      count("반-학생", enrollRows.length, await insertMany(v2, "class_students", ["classId", "studentId", "enrolledAt", "removedAt"], enrollRows));
      count("연습 과제", taskRows.length, await insertMany(v2, "practice_tasks", ["id", "classId", "name", "sortOrder", "hiddenAt", "createdAt", "updatedAt"], taskRows));
      count("출석", attendanceRows.length, await insertMany(v2, "attendances", ["id", "classId", "studentId", "classStart", "classEnd", "closesAt", "entryAt", "exitAt", "exitSource", "createdAt"], attendanceRows));
      count("제출", submissionRows.length, await insertMany(v2, "submissions", ["id", "classId", "studentId", "taskId", "classStart", "durationSeconds", "memo", "submittedAt"], submissionRows));
      count("보호자 링크", guardianRows.length, await insertMany(v2, "guardian_links", ["id", "studentId", "tokenHash", "createdAt", "revokedAt", "lastAccessedAt"], guardianRows));
      count("업데이트 글", updateRows.length, await insertMany(v2, "updates", ["id", "title", "body", "changeType", "version", "appliedOn", "targetPage", "createdBy", "createdAt", "updatedAt"], updateRows));
      count("업데이트 읽음", readRows.length, await insertMany(v2, "update_reads", ["userId", "lastReadAt"], readRows));

      await v2.query(apply ? "COMMIT" : "ROLLBACK");
    } catch (error) {
      await v2.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      v2.release();
    }

    // ---------- 사진 ----------
    const jpegFiles = files.filter((f) => importedSubmissions.has(f.submissionId) && f.mimeType === "image/jpeg");
    for (const f of files) {
      if (!importedSubmissions.has(f.submissionId)) skip(report, "사진: 제출을 이전하지 않아 제외", f.id);
      else if (f.mimeType !== "image/jpeg") skip(report, `사진: JPEG가 아님(${f.mimeType ?? "알 수 없음"})`, f.id);
    }
    report.photos = { planned: jpegFiles.length, saved: 0, alreadyThere: 0, failed: [] };

    // 미리보기에서도 Google 접근이 되는지 한 장만 확인합니다.
    let drive: ReturnType<typeof driveClient> | null = null;
    try {
      const v1Env = parseEnv(await readFile(v1EnvPath, "utf8")) as Record<string, string | undefined>;
      drive = driveClient(v1Env);
      if (!apply && jpegFiles[0]) report.notes.push(`Google Drive 접근 확인(첫 사진): ${await drive.check(jpegFiles[0].googleFileId)}`);
    } catch (error) {
      report.notes.push(`Google Drive 준비 실패: ${(error as Error).message}`);
    }

    if (apply && withPhotos) {
      if (!drive) throw new Error("Google Drive에 접근할 수 없어 사진을 옮기지 못했습니다. (DB 행은 이미 확정됐고, 같은 명령을 다시 실행하면 이어서 합니다.)");
      const existing = new Set((await v2Pool.query(`SELECT id FROM submission_photos`)).rows.map((r: { id: string }) => r.id));
      const positionOf = new Map<string, number>();
      for (const f of jpegFiles) {
        const photoId = uuidFor(`photo:${f.id}`);
        const position = (positionOf.get(f.submissionId) ?? 0) + 1;
        positionOf.set(f.submissionId, position);
        if (existing.has(photoId)) { report.photos.alreadyThere++; continue; }
        try {
          const bytes = await drive.download(f.googleFileId);
          const size = readJpegSize(bytes);
          if (!size) throw new Error("JPEG가 아님");
          const submission = importedSubmissions.get(f.submissionId)!;
          const { year, month } = kstParts(submission.submittedAt);
          const dir = path.posix.join(String(year), String(month).padStart(2, "0"), uuidFor(submission.id));
          const storagePath = path.posix.join(dir, `${photoId}.jpg`);
          const target = path.resolve(attachmentDir!, storagePath);
          if (!target.startsWith(path.resolve(attachmentDir!) + path.sep)) throw new Error("저장 경로가 폴더 밖");
          await mkdir(path.dirname(target), { recursive: true });
          await writeFile(`${target}.part`, bytes);
          await rename(`${target}.part`, target);
          if ((await stat(target)).size !== bytes.byteLength) throw new Error("저장 후 크기 불일치");
          await v2Pool.query(
            `INSERT INTO submission_photos (id, "submissionId", position, "storagePath", "byteSize", width, height, "createdAt") VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING`,
            [photoId, uuidFor(submission.id), position, storagePath, bytes.byteLength, size.width, size.height, f.createdAt],
          );
          report.photos.saved++;
        } catch (error) {
          report.photos.failed.push(`${f.id}: ${(error as Error).message}`);
        }
      }
    }

    // ---------- 보고 ----------
    console.log(`\n=== v1 → v2 이전 ${apply ? "(확정)" : "(미리보기, 아무것도 저장하지 않음)"} ===`);
    for (const [name, c] of Object.entries(report.counts)) console.log(`${name.padEnd(12)} 대상 ${String(c.planned).padStart(5)}  새로 넣음 ${String(c.inserted).padStart(5)}  이미 있음 ${String(c.planned - c.inserted).padStart(5)}`);
    for (const [reason, ids] of Object.entries(report.skipped)) console.log(`건너뜀 ${ids.length}건 — ${reason}`);
    if (report.photos) console.log(`사진 대상 ${report.photos.planned}장${apply && withPhotos ? ` · 저장 ${report.photos.saved} · 이미 있음 ${report.photos.alreadyThere} · 실패 ${report.photos.failed.length}` : ""}`);
    for (const note of report.notes) console.log(`참고: ${note}`);
    if (apply) {
      const dir = process.env.BACKUP_DIR;
      if (dir) {
        const file = path.join(dir, `import-v1-${report.startedAt.replace(/[:.]/g, "-")}.json`);
        await writeFile(file, JSON.stringify(report, null, 2));
        console.log(`보고서: ${file}`);
      }
      if (report.photos && report.photos.failed.length > 0) process.exitCode = 1;
    }
  } finally {
    v1.release();
    await v1Pool.end();
    await v2Pool.end();
  }
}

main().catch((error) => {
  console.error("이전 실패:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
