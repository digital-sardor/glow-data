"use client";

import { createContext, useContext, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { PhotoCapture } from "./photo-capture";
import type { PhotoUploadPhase } from "./use-photo-upload";

const UploadState = createContext<(phase: PhotoUploadPhase) => void>(() => {});
export const useAdvancedUpload = () => useContext(UploadState);

export function PhotoOptions({ advanced, onPhase, ...props }: ComponentProps<typeof PhotoCapture> & { advanced?: ReactNode }) {
  const router = useRouter();
  const attemptedUpload = useRef(false);
  const [angles, setAngles] = useState(false);
  const [phase, setPhase] = useState<PhotoUploadPhase>("idle");
  const activePhase = useRef<PhotoUploadPhase>("idle");
  useEffect(() => {
    function follow() { if (location.hash === "#medical-camera" && activePhase.current === "idle") setAngles(true); }
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);
  function report(next: PhotoUploadPhase) {
    if (next === "uploading") attemptedUpload.current = true;
    activePhase.current = next;
    setPhase(next);
    onPhase?.(next);
  }
  function changeMode(next: boolean) {
    if (next === angles || activePhase.current !== "idle") return;
    setAngles(next);
    if (attemptedUpload.current) { attemptedUpload.current = false; router.refresh(); }
  }
  return <UploadState.Provider value={report}>
    {advanced && <div className="seg" role="group" aria-label="Способ съёмки">
      <button type="button" disabled={phase !== "idle"} aria-pressed={!angles} onClick={() => changeMode(false)}>Быстрое фото</button>
      <button type="button" disabled={phase !== "idle"} aria-pressed={angles} onClick={() => changeMode(true)}>По ракурсам</button>
    </div>}
    {angles && advanced ? advanced : <PhotoCapture {...props} onPhase={report} />}
  </UploadState.Provider>;
}
