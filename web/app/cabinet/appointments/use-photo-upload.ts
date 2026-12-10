"use client";

import { useRef, useState } from "react";
import { browserUuid } from "../../../lib/browser-uuid";
import { finishPhoto, reservePhoto } from "../photo-actions";
import { isSupportedPhotoType, photoLimit, type Photo } from "../../../lib/photo-metadata";

export type PhotoUploadPhase = "idle" | "uploading" | "retry";
type Details = Pick<Photo, "kind" | "angle">;
type Draft = Details & { id: string; blob?: Blob; stored: boolean };

export function usePhotoUpload(appointmentId: string, onSaved: (photo: Photo) => void, onPhase?: (phase: PhotoUploadPhase) => void) {
  const [phase, setPhase] = useState<PhotoUploadPhase>("idle");
  const [error, setError] = useState("");
  const draft = useRef<Draft | null>(null);
  const sending = useRef(false);

  function report(next: PhotoUploadPhase) {
    setPhase(next);
    onPhase?.(next);
  }

  async function send(photo: Draft, prepare?: () => Promise<Blob>) {
    if (sending.current) return;
    sending.current = true;
    report("uploading");
    setError("");
    try {
      if (!photo.blob && prepare) photo.blob = await prepare();
      const blob = photo.blob;
      if (!blob || !isSupportedPhotoType(blob.type) || blob.size < 16 || blob.size > photoLimit) {
        draft.current = null;
        setError("Выберите JPEG, PNG или WebP размером до 12 МБ.");
        return;
      }

      if (!photo.stored) {
        const slot = await reservePhoto(appointmentId, photo.id, photo.kind, photo.angle, blob.type, blob.size);
        if (slot.error) throw new Error(slot.error);
        if (slot.upload) {
          const uploaded = await fetch(slot.upload, {
            method: "PUT", body: blob, headers: { "Content-Type": blob.type, "If-None-Match": "*" },
            credentials: "omit", referrerPolicy: "no-referrer",
          });
          // The first PUT may have succeeded even if its response was lost.
          if (!uploaded.ok && uploaded.status !== 412) throw new Error("Не удалось загрузить фото. Повторите попытку.");
        }
        photo.stored = true;
      }

      const saved = await finishPhoto(appointmentId, photo.id);
      if (!saved.photo) {
        if (saved.permanent) {
          draft.current = null;
          setError(saved.error);
          return;
        }
        if (saved.reupload) photo.stored = false;
        throw new Error(saved.error);
      }
      draft.current = null;
      onSaved(saved.photo);
    } catch (failure) {
      if (!photo.blob) {
        draft.current = null;
        setError("Устройство не смогло подготовить фото. Выберите JPEG, PNG или WebP.");
      } else {
        const message = failure instanceof Error && !(failure instanceof TypeError)
          ? failure.message : "Не удалось получить подтверждение. Повторите загрузку.";
        setError(message);
      }
    } finally {
      sending.current = false;
      report(draft.current ? "retry" : "idle");
    }
  }

  function start(details: Details, prepare: () => Promise<Blob>) {
    if (draft.current || sending.current) return;
    const photo = { id: browserUuid(), stored: false, ...details };
    draft.current = photo;
    void send(photo, prepare);
  }

  function retry() {
    if (draft.current) void send(draft.current);
  }

  function discard() {
    if (sending.current) return;
    draft.current = null;
    setError("");
    report("idle");
  }

  return { phase, error, start, retry, discard };
}
