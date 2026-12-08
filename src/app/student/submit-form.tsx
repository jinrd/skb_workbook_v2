"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { ImagePlus, Send, X } from "lucide-react";
import {
  MAX_HOURS,
  MEMO_MAX,
  PHOTO_JPEG_QUALITY,
  PHOTO_LONG_EDGE,
  PHOTO_THUMB_EDGE,
  PHOTO_THUMB_QUALITY,
} from "@/lib/submission-schemas";
import { describedBy, FieldError, ResetOnLeave } from "@/app/teacher/dashboard/classes/class-form-fields";
import { submitAction, type SubmitState } from "./actions";
import { useStudentTabs } from "./student-tabs";

type Task = { id: string; name: string };
type Photo = { key: string; blob: Blob; thumb: Blob; url: string };

/**
 * 학생 연습 제출 폼(휴대폰). 과제 → 완성 시간(시·분·초) → 사진 → 메모 → [제출].
 * 완성 시간은 과제를 한 번 끝내는 데 걸린 시간입니다(짧을수록 좋음, 2026-12-06 사용자 확인).
 * 사진은 고르는 즉시 휴대폰에서 긴 변 2048px JPEG로 줄입니다(위치정보 제거, HEIC도 JPEG로, 2026-12-06 결정).
 * 성공하면 칸을 모두 비우고, 화면을 떠나도 비웁니다(ResetOnLeave).
 */
export function SubmitForm(props: { tasks: Task[]; maxFiles: number; maxFileSizeMb: number }) {
  return (
    <ResetOnLeave>
      <Form {...props} />
    </ResetOnLeave>
  );
}

function Form({ tasks, maxFiles, maxFileSizeMb }: { tasks: Task[]; maxFiles: number; maxFileSizeMb: number }) {
  const [state, formAction, pending] = useActionState<SubmitState, FormData>(submitAction, {
    fieldErrors: {},
  });
  const formRef = useRef<HTMLFormElement>(null);
  const [hours, setHours] = useState("");
  const [minutes, setMinutes] = useState("");
  const [seconds, setSeconds] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [shrinking, setShrinking] = useState(false);
  const [doneNotice, setDoneNotice] = useState(false);
  const tabs = useStudentTabs();

  // 오류가 난 칸을 고치면 그 칸의 오류를 바로 지웁니다(design-guide: useFieldErrors와 같은 원리).
  // 빠른 버튼·사진처럼 입력 칸 이벤트가 없는 조작도 있어 칸 묶음 이름으로 직접 지웁니다.
  type FieldName = keyof SubmitState["fieldErrors"];
  const [cleared, setCleared] = useState({ source: state, names: new Set<FieldName>() });
  const clearedNames = cleared.source === state ? cleared.names : new Set<FieldName>();
  const clearError = (name: FieldName) => {
    if (!state.fieldErrors[name] || clearedNames.has(name)) return;
    setCleared({ source: state, names: new Set(clearedNames).add(name) });
  };
  const errorsOf = (name: FieldName) => (clearedNames.has(name) ? undefined : state.fieldErrors[name]);

  // 성공하면 칸을 비웁니다. 실패하면 첫 오류 칸으로 포커스를 옮깁니다.
  const lastDone = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (state.doneAt && state.doneAt !== lastDone.current) {
      lastDone.current = state.doneAt;
      formRef.current?.reset();
      setHours("");
      setMinutes("");
      setSeconds("");
      setPhotos((old) => {
        old.forEach((p) => URL.revokeObjectURL(p.url));
        return [];
      });
      setDoneNotice(true);
      return;
    }
    setDoneNotice(false);
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state]);

  // 화면을 떠나면 미리보기 주소를 풉니다.
  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  async function addPhotos(files: FileList | null) {
    if (!files || files.length === 0) return;
    setPhotoError(null);
    setDoneNotice(false);
    const room = maxFiles - photos.length;
    const picked = Array.from(files).slice(0, Math.max(0, room));
    if (files.length > room) setPhotoError(`사진은 ${maxFiles}장까지 넣을 수 있습니다.`);
    setShrinking(true);
    const added: Photo[] = [];
    for (const file of picked) {
      try {
        const { blob, thumb } = await shrinkPhoto(file);
        if (blob.size > maxFileSizeMb * 1024 * 1024) {
          setPhotoError(`사진 1장은 ${maxFileSizeMb}MB까지입니다.`);
          continue;
        }
        added.push({ key: crypto.randomUUID(), blob, thumb, url: URL.createObjectURL(thumb) });
      } catch {
        setPhotoError("열 수 없는 사진이 있습니다. 다른 사진을 골라 주세요.");
      }
    }
    setPhotos((old) => [...old, ...added]);
    if (added.length > 0) clearError("photos");
    setShrinking(false);
  }

  function removePhoto(key: string) {
    setPhotos((old) => {
      const target = old.find((p) => p.key === key);
      if (target) URL.revokeObjectURL(target.url);
      return old.filter((p) => p.key !== key);
    });
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    formData.delete("pick");
    photos.forEach((p, i) => {
      formData.append("photos", new File([p.blob], `photo-${i + 1}.jpg`, { type: "image/jpeg" }));
      formData.append("thumbs", new File([p.thumb], `thumb-${i + 1}.jpg`, { type: "image/jpeg" }));
    });
    startTransition(() => formAction(formData));
  }

  const errors = {
    taskId: errorsOf("taskId"),
    duration: errorsOf("duration"),
    memo: errorsOf("memo"),
    photos: errorsOf("photos"),
  };
  const photoErrors = photoError ? [photoError] : errors.photos;

  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-6" noValidate>
      <fieldset className="flex flex-col gap-2" aria-describedby={describedBy("task-error", !!errors.taskId)}>
        <legend className="mb-2 text-sm font-medium">연습한 과제</legend>
        <div className="grid grid-cols-2 gap-2">
          {tasks.map((task, i) => (
            <label
              key={task.id}
              className="flex min-h-11 items-center rounded-lg border border-border-strong bg-card px-3 text-base has-checked:border-primary has-checked:bg-secondary has-checked:font-semibold has-focus-visible:ring-2 has-focus-visible:ring-primary"
            >
              <input
                type="radio"
                name="taskId"
                value={task.id}
                defaultChecked={tasks.length === 1}
                onChange={() => clearError("taskId")}
                aria-invalid={i === 0 && errors.taskId ? true : undefined}
                className="sr-only"
              />
              <span className="break-words">{task.name}</span>
            </label>
          ))}
        </div>
        <FieldError id="task-error" messages={errors.taskId} />
      </fieldset>

      <fieldset className="flex flex-col gap-2" aria-describedby={describedBy("duration-error", !!errors.duration)}>
        <legend className="mb-2 text-sm font-medium">완성 시간</legend>
        <div className="flex items-center gap-2">
          <input
            name="hours"
            inputMode="numeric"
            aria-label="시간"
            maxLength={2}
            value={hours}
            onChange={(e) => {
              setHours(e.target.value.replace(/\D/g, ""));
              clearError("duration");
            }}
            aria-invalid={errors.duration ? true : undefined}
            className="field-input field-number min-w-0"
          />
          <span className="shrink-0 text-sm whitespace-nowrap">시간</span>
          <input
            name="minutes"
            inputMode="numeric"
            aria-label="분"
            maxLength={2}
            value={minutes}
            onChange={(e) => {
              setMinutes(e.target.value.replace(/\D/g, ""));
              clearError("duration");
            }}
            aria-invalid={errors.duration ? true : undefined}
            className="field-input field-number min-w-0"
          />
          <span className="shrink-0 text-sm whitespace-nowrap">분</span>
          <input
            name="seconds"
            inputMode="numeric"
            aria-label="초"
            maxLength={2}
            value={seconds}
            onChange={(e) => {
              setSeconds(e.target.value.replace(/\D/g, ""));
              clearError("duration");
            }}
            aria-invalid={errors.duration ? true : undefined}
            className="field-input field-number min-w-0"
          />
          <span className="shrink-0 text-sm whitespace-nowrap">초</span>
        </div>
        <p className="field-help">과제를 한 번 끝내는 데 걸린 시간을 적어 주세요. {MAX_HOURS}시간까지 입력할 수 있습니다.</p>
        <FieldError id="duration-error" messages={errors.duration} />
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">
          사진 {photos.length}/{maxFiles}장
        </legend>
        {photos.length > 0 && (
          <ul className="grid grid-cols-3 gap-2">
            {photos.map((photo, i) => (
              <li key={photo.key} className="relative aspect-square overflow-hidden rounded-lg border">
                {/* 휴대폰 안의 미리보기(blob 주소)라 next/image를 쓰지 않습니다. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.url} alt={`고른 사진 ${i + 1}`} className="size-full object-cover" />
                <button
                  type="button"
                  onClick={() => removePhoto(photo.key)}
                  aria-label={`사진 ${i + 1} 빼기`}
                  className="absolute top-1 right-1 inline-flex size-11 items-center justify-center rounded-lg bg-card/90"
                >
                  <X aria-hidden className="size-5" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {photos.length < maxFiles && (
          <label className="btn-secondary cursor-pointer has-focus-visible:ring-2 has-focus-visible:ring-primary">
            <ImagePlus aria-hidden className="size-4" />
            {shrinking ? "사진 준비 중…" : "사진 넣기"}
            <input
              type="file"
              name="pick"
              accept="image/*"
              multiple
              disabled={shrinking}
              aria-invalid={photoErrors ? true : undefined}
              aria-describedby={describedBy("photos-error", !!photoErrors, "photos-help")}
              onChange={(e) => {
                void addPhotos(e.target.files);
                e.target.value = "";
              }}
              className="sr-only"
            />
          </label>
        )}
        <p id="photos-help" className="field-help">
          1장 이상 넣어 주세요. 올릴 때 크기를 줄입니다.
        </p>
        <FieldError id="photos-error" messages={photoErrors} />
      </fieldset>

      <label className="field-label">
        메모 (선택)
        <textarea
          name="memo"
          rows={3}
          maxLength={MEMO_MAX}
          onChange={() => clearError("memo")}
          aria-invalid={errors.memo ? true : undefined}
          aria-describedby={describedBy("memo-error", !!errors.memo)}
          className="field-input py-2"
        />
        <span className="field-help">{MEMO_MAX}자까지</span>
        <FieldError id="memo-error" messages={errors.memo} />
      </label>

      {state.error && (
        <p role="alert" className="field-error">
          {state.error}
        </p>
      )}
      {doneNotice && (
        <div role="status" className="flex flex-col items-start gap-2 rounded-lg bg-secondary p-3 text-sm">
          <p>제출했습니다.</p>
          {tabs && (
            <button type="button" onClick={tabs.showHistory} className="btn-secondary">
              제출 내역 보기
            </button>
          )}
        </div>
      )}

      <button type="submit" disabled={pending || shrinking} className="btn-primary">
        <Send aria-hidden className="size-4" />
        {pending ? "제출 중…" : "제출"}
      </button>
    </form>
  );
}

/**
 * 사진을 긴 변 PHOTO_LONG_EDGE px JPEG(원본)와 PHOTO_THUMB_EDGE px JPEG(목록용 썸네일)로 줄입니다.
 * 캔버스에 다시 그리므로 위치정보(EXIF)가 남지 않습니다.
 * <img>로 열어 브라우저가 회전 정보를 반영하게 하고, 아이폰 HEIC도 Safari가 열어 JPEG로 바꿉니다.
 */
async function shrinkPhoto(file: File): Promise<{ blob: Blob; thumb: Blob }> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const [blob, thumb] = await Promise.all([
      drawJpeg(img, PHOTO_LONG_EDGE, PHOTO_JPEG_QUALITY),
      drawJpeg(img, PHOTO_THUMB_EDGE, PHOTO_THUMB_QUALITY),
    ]);
    return { blob, thumb };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function drawJpeg(img: HTMLImageElement, longEdge: number, quality: number): Promise<Blob> {
  const scale = Math.min(1, longEdge / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  context.drawImage(img, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("toBlob");
  return blob;
}
