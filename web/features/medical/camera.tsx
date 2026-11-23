"use client";
import { useAdvancedUpload } from "../../app/cabinet/appointments/photo-options";
import { useEffect, useRef, useState } from "react";
import { PhotoTile } from "../../components/ui/photo-tile";
import { Button, Field, Input, Notice, Row, Select, Stack, Tag } from "../../components/ui";
import { finishPhoto, reservePhoto } from "../../app/cabinet/photo-actions";
import { photoLabels, photoLimit, type Photo, type PhotoKind } from "../../lib/photo-metadata";
import { useVisitEditor } from "../services/visit-context";

type Draft = { id: string; blob: Blob; angle: string; kind: PhotoKind };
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
    [starting, setStarting] = useState(false),
    [busy, setBusy] = useState(false);
  const [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const video = useRef<HTMLVideoElement>(null),
    root = useRef<HTMLDivElement>(null),
    stream = useRef<MediaStream | null>(null);
  const draft = useRef<Draft | null>(null),
    sending = useRef(false),
    capturing = useRef(false),
    generation = useRef(0);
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
  async function upload(d: Draft) {
    if (sending.current) return;
    sending.current = true;
    draft.current = d;
    setBusy(true); reportUpload(true);
    setError("");
    setMessage("");
    try {
      if (
        !["image/jpeg", "image/png", "image/webp"].includes(d.blob.type) ||
        d.blob.size < 16 ||
        d.blob.size > photoLimit
      ) {
        draft.current = null;
        throw new Error("Выберите JPEG, PNG или WebP размером до 12 МБ.");
      }
      const slot = await reservePhoto(appointmentId, d.id, d.kind, d.angle, d.blob.type, d.blob.size);
      if (slot.error) throw new Error(slot.error);
      if (slot.upload) {
        const res = await fetch(slot.upload, {
          method: "PUT",
          body: d.blob,
          headers: { "Content-Type": d.blob.type, "If-None-Match": "*" },
          credentials: "omit",
          referrerPolicy: "no-referrer",
        });
        if (!res.ok && res.status !== 412) throw new Error("Не удалось загрузить кадр.");
      }
      const saved = await finishPhoto(appointmentId, d.id);
      if (!saved.photo) throw new Error(saved.error || "Фото не подтверждено.");
      setAdded((list) => [...list, saved.photo!]);
      draft.current = null;
      setMessage(d.angle ? "Кадр сохранён · " + d.angle : "Кадр сохранён");
      setChosen(null);
    } catch (e) {
      setError(
        e instanceof TypeError
          ? "Не удалось связаться с хранилищем."
          : e instanceof Error
            ? e.message
            : "Не удалось сохранить фото.",
      );
    } finally {
      setBusy(false); reportUpload(false);
      sending.current = false;
    }
  }
  async function capture() {
    const v = video.current;
    if (!v?.videoWidth || !v.videoHeight || busy || capturing.current) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setError("Устройство не смогло подготовить кадр.");
      return;
    }
    capturing.current = true;
    try {
      ctx.drawImage(v, 0, 0);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
      if (blob) await upload({ id: crypto.randomUUID(), blob, angle, kind });
      else setError("Устройство не смогло сохранить кадр.");
    } finally {
      capturing.current = false;
    }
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
            <Select value={kind} onChange={(e) => setKind(e.target.value as PhotoKind)} disabled={busy}>
              {Object.entries(photoLabels).map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          {required.length > 0 && (
            <Field label="Ракурс кадра">
              <Select value={choice} onChange={(e) => setChosen(e.target.value)} disabled={busy}>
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
            disabled={busy}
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
              <Button type="button" icon="camera" onClick={capture} disabled={busy}>
                Сохранить кадр
              </Button>
              <Button type="button" onClick={stop}>
                Закрыть камеру
              </Button>
            </>
          ) : (
            <Button type="button" icon="camera" onClick={start} disabled={starting || busy}>
              {starting ? "Открываем камеру…" : "Открыть камеру"}
            </Button>
          )}
        </div>
        <Field label="Выбрать готовый кадр">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={(e) => {
              const blob = e.target.files?.[0];
              e.target.value = "";
              if (blob) void upload({ id: crypto.randomUUID(), blob, kind, angle });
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
        {error && draft.current && (
          <Button
            type="button"
            onClick={() => {
              if (draft.current) void upload(draft.current);
            }}
          >
            Повторить загрузку
          </Button>
        )}
      </Stack>
    </div>
  );
}
