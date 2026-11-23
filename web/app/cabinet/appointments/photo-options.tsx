"use client";

import { createContext, useContext, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { PhotoCapture } from "./photo-capture";

const UploadState = createContext<(busy: boolean) => void>(() => {});
export const useAdvancedUpload = () => useContext(UploadState);

export function PhotoOptions({ advanced, onBusy, ...props }: ComponentProps<typeof PhotoCapture> & { advanced?: ReactNode }) {
  const router = useRouter();
  const attemptedUpload = useRef(false);
  const [angles, setAngles] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    function follow() { if (location.hash === "#medical-camera") setAngles(true); }
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);
  function report(value: boolean) {
    if (value) attemptedUpload.current = true;
    setBusy(value);
    onBusy?.(value);
  }
  function changeMode(next: boolean) {
    if (next === angles || busy) return;
    setAngles(next);
    if (attemptedUpload.current) { attemptedUpload.current = false; router.refresh(); }
  }
  return <UploadState.Provider value={report}>
    {advanced && <div className="seg" role="group" aria-label="Способ съёмки">
      <button type="button" disabled={busy} aria-pressed={!angles} onClick={() => changeMode(false)}>Быстрое фото</button>
      <button type="button" disabled={busy} aria-pressed={angles} onClick={() => changeMode(true)}>По ракурсам</button>
    </div>}
    {angles && advanced ? advanced : <PhotoCapture {...props} onBusy={report} />}
  </UploadState.Provider>;
}
