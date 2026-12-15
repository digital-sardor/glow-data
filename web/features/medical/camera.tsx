"use client";
import { useAdvancedUpload } from "../../app/cabinet/appointments/photo-options";
import { useEffect, useRef, useState } from "react";
import { PhotoTile } from "../../components/ui/photo-tile";
import { Button, Field, Input, Notice, Row, Select, Stack, Tag } from "../../components/ui";
import { PhotoUploadProblem } from "../../app/cabinet/appointments/photo-upload-problem";
import { usePhotoUpload } from "../../app/cabinet/appointments/use-photo-upload";
import { photoLabels, type Photo, type PhotoKind } from "../../lib/photo-metadata";
import { useVisitEditor } from "../services/visit-context";

const norm = (s: string) => s.trim().toLocaleLowerCase("ru-RU");
export function CameraEditor({
  appointmentId,
  service,
  services,
  current,
  previous,
}: {
  appointmentId: string;
  service: string;
  services: { name: string; angles: string[] }[];
  current: Photo[];
  previous: { id: string; angle: string }[];
}) {
  const reportUpload = useAdvancedUpload();
  const editor = useVisitEditor();
  const required = services.find((s) => s.name === (editor?.service ?? service).trim())?.angles ?? [];
  const [added, setAdded] = useState<Photo[]>([]);
  const photos = [...new Map([...current, ...added].map((p) => [p.id, p])).values()];
  const taken = new Set(photos.map((p) => norm(p.angle)));
  const [chosen, setChosen] = useState<string | null>(null),
    [custom, setCustom] = useState("");
  const choice =
    chosen !== null && (chosen === "" || required.includes(chosen))
      ? chosen
      : (required.find((a) => !taken.has(norm(a))) ?? required[0] ?? "");
  const angle = (choice || custom).trim(),
    reference = previous.find((p) => norm(p.angle) === norm(angle));
  const [kind, setKind] = useState<PhotoKind>("before"),
    [opacity, setOpacity] = useState(45);
  const [running, setRunning] = useState(false),
    [starting, setStarting] = useState(false);
  const [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const video = useRef<HTMLVideoElement>(null),
    root = useRef<HTMLDivElement>(null),
    stream = useRef<MediaStream | null>(null);
  const generation = useRef(0);
  const upload = usePhotoUpload(appointmentId, photo => {
    setAdded(list => [...list, photo]);
    setMessage(photo.angle ? "Кадр сохранён · " + photo.angle : "Кадр сохранён");
    setChosen(null);
  }, reportUpload, "camera");
  const busy = upload.phase === "uploading";
  const locked = upload.phase !== "idle";
  function stop() {
    generation.current++;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    setRunning(false);
    setStarting(false);
  }
  useEffect(() => {
    const panel = root.current?.closest("details");
    const onToggle = () => {
      if (!panel?.open) stop();
    };
    const onHide = () => {
      if (document.hidden) stop();
    };
    panel?.addEventListener("toggle", onToggle);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      panel?.removeEventListener("toggle", onToggle);
      document.removeEventListener("visibilitychange", onHide);
      stop();
    };
  }, []);
  async function start() {
    const token = ++generation.current;
    setStarting(true);
    setError("");
    setMessage("");
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      if (token !== generation.current || !video.current) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = media;
      video.current.srcObject = media;
      await video.current.play();
      if (token === generation.current) setRunning(true);
    } catch {
      if (token === generation.current) {
        stop();
        setError("Камера недоступна. Разрешите доступ или выберите готовый кадр.");
      }
    } finally {
      if (token === generation.current) setStarting(false);
    }
  }
  function capture() {
    const v = video.current;
    if (!v?.videoWidth || !v.videoHeight || locked) return;
    setError("");
    setMessage("");
    upload.start({ angle, kind }, async () => {
      const canvas = document.createElement("canvas");
      canvas.width = v.videoWidth;
      canvas.height = v.videoHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Устройство не смогло подготовить кадр.");
      ctx.drawImage(v, 0, 0);
      return new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Устройство не смогло подготовить кадр.")), "image/jpeg", 0.92);
      });
    });
  }
  return (
    <div ref={root}>
      <Stack>
        {!!required.length && (
          <div className="medical-tags" aria-label="Обязательные ракурсы">
            {required.map((a) => (
              <Tag key={a} tone={taken.has(norm(a)) ? "good" : "neutral"}>
                {a} · {taken.has(norm(a)) ? "снят" : "нужен"}
              </Tag>
            ))}
          </div>
        )}
        <Row>
          <Field label="Тип кадра">
            <Select value={kind} onChange={(e) => setKind(e.target.value as PhotoKind)} disabled={locked}>
              {Object.entries(photoLabels).map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          {required.length > 0 && (
            <Field label="Ракурс кадра">
              <Select value={choice} onChange={(e) => setChosen(e.target.value)} disabled={locked}>
                {required.map((a) => (
                  <option key={a}>{a}</option>
                ))}
                <option value="">Свой ракурс</option>
              </Select>
            </Field>
          )}
        </Row>
        {!choice && (
          <Input
            label="Название ракурса"
            maxLength={80}
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            disabled={locked}
          />
        )}
        <div className="medical-camera" hidden={!running && !starting}>
          <video muted autoPlay playsInline ref={video} />
          {running && reference && (
            <img
              src={"/api/records/photos/" + reference.id}
              alt="Прошлый кадр этого ракурса"
              style={{ opacity: opacity / 100 }}
            />
          )}
        </div>
        {running && reference && (
          <Input
            label="Видимость прошлого кадра"
            type="range"
            min={0}
            max={100}
            value={opacity}
            onChange={(e) => setOpacity(Number(e.target.value))}
          />
        )}
        {running && !reference && <p className="small muted">Прошлого кадра для этого ракурса пока нет.</p>}
        <div className="medical-tools">
          {running ? (
            <>
              <Button type="button" icon="camera" onClick={capture} disabled={locked}>
                Сохранить кадр
              </Button>
              <Button type="button" onClick={stop}>
                Закрыть камеру
              </Button>
            </>
          ) : (
            <Button type="button" icon="camera" onClick={start} disabled={starting || locked}>
              {starting ? "Открываем камеру…" : "Открыть камеру"}
            </Button>
          )}
        </div>
        <Field label="Выбрать готовый кадр">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={locked}
            onChange={(e) => {
              const blob = e.target.files?.[0];
              e.target.value = "";
              if (blob) {
                setError("");
                setMessage("");
                upload.start({ kind, angle }, async () => blob);
              }
            }}
          />
        </Field>
        {busy && <Notice>Сохраняем кадр…</Notice>}
        {message && <Notice tone="good">{message}</Notice>}
        {photos.length > 0 && (
          <ul className="photo-strip" aria-label="Снимки этого приёма">
            {photos.map((p) => (
              <li key={p.id}>
                <PhotoTile photo={p} href={"/cabinet/photos/" + p.id} />
              </li>
            ))}
          </ul>
        )}
        {error && <Notice error>{error}</Notice>}
        <PhotoUploadProblem error={upload.error} retry={upload.phase === "retry" ? upload.retry : undefined} discard={upload.discard} />
      </Stack>
    </div>
  );
}
