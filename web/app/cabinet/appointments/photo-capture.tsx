"use client";

import { useId, useRef, useState, type ChangeEvent } from "react";
import { Button, Disclosure, Field, Icon, Input, Notice, Row, Select, Stack } from "../../../components/ui";
import { PhotoTile } from "../../../components/ui/photo-tile";
import { photoLabels, photoLimit, type Photo, type PhotoKind } from "../../../lib/photo-metadata";
import { finishPhoto, reservePhoto } from "../photo-actions";
import { toast } from "../../../components/ui/toast";

async function browserPhoto(file: File): Promise<Blob> {
  if (["image/jpeg", "image/png", "image/webp"].includes(file.type)) return file;
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 2560 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Устройство не смогло подготовить фото.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(result => result ? resolve(result) : reject(new Error("Устройство не смогло подготовить фото.")), "image/jpeg", 0.94);
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

const shortLabel = { before: "До", after: "После", control: "Контроль" } as const;

type Draft = { id: string; file: File; kind: PhotoKind; angle: string; content?: Blob };

export function PhotoCapture({ appointmentId, initial = "before", initialPhotos, onBusy, compact = false }: {
  appointmentId: string; initial?: PhotoKind; initialPhotos: Photo[]; onBusy?: (busy: boolean) => void;
  /** Полоса: плитка «добавить» и миниатюры в один ряд, тип и ракурс — в раскрытии (экран закрытия приёма). */
  compact?: boolean;
}) {
  // После перезагрузки: если «До» уже снято, следующий снимок по умолчанию — «После» (критик-косметолог, круг 3).
  const [kind, setKind] = useState<PhotoKind>(() => initial === "before" && initialPhotos.some(photo => photo.kind === "before") ? "after" : initial);
  const [angle, setAngle] = useState("");
  const [added, setAdded] = useState<Photo[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<PhotoKind | null>(null);
  const draft = useRef<Draft | null>(null);
  const sending = useRef(false);
  const inputId = useId();
  const hintId = inputId + "-hint";

  async function upload(photo: Draft) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    onBusy?.(true);
    setSaved(null);
    setError("");
    try {
      photo.content ??= await browserPhoto(photo.file);
      const { type, size } = photo.content;
      if (size < 16 || size > photoLimit) {
        setError("Выберите фото размером до 12 МБ.");
        draft.current = null;
        return;
      }
      const slot = await reservePhoto(appointmentId, photo.id, photo.kind, photo.angle, type, size);
      if (slot.error) { setError(slot.error); return; }
      if (slot.upload) {
        const result = await fetch(slot.upload, {
          method: "PUT", headers: { "Content-Type": type, "If-None-Match": "*" },
          body: photo.content, credentials: "omit", referrerPolicy: "no-referrer",
        });
        if (!result.ok && result.status !== 412) {
          setError("Хранилище отклонило загрузку. Повторите попытку.");
          return;
        }
      }
      const confirmation = await finishPhoto(appointmentId, photo.id);
      if (!confirmation.photo) {
        setError(confirmation.error || "Подтвердить фото не удалось.");
        return;
      }
      const ready = confirmation.photo;
      setAdded(list => [...list, ready]);
      setSaved(photo.kind);
      // После «до» следующий снимок почти всегда «после» — переключаем сами, тип можно поменять в раскрытии.
      if (photo.kind === "before") setKind("after");
      toast(`Фото «${shortLabel[photo.kind]}» сохранено`);
      draft.current = null;
    } catch {
      setError(photo.content ? "Не удалось загрузить фото. Повторите попытку." :
        "Устройство не смогло открыть файл. Выберите JPEG, PNG или WebP.");
    } finally {
      sending.current = false;
      setBusy(false);
      onBusy?.(false);
    }
  }

  function capture(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || sending.current) return;
    const next = { id: crypto.randomUUID(), file, kind, angle: angle.trim() };
    draft.current = next;
    void upload(next);
  }

  const photos = initialPhotos.concat(added.filter(photo => !initialPhotos.some(existing => existing.id === photo.id)));
  const settings = <Row>
    <Field label="Тип фото"><Select value={kind} onChange={event => setKind(event.target.value as PhotoKind)} disabled={busy}>
      {Object.entries(photoLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
    </Select></Field>
    <Input label="Ракурс" value={angle} onChange={event => setAngle(event.target.value)} maxLength={80} disabled={busy} placeholder="Например, анфас"
      onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }} />
  </Row>;
  const caption = `${photoLabels[kind]}${angle.trim() ? " · " + angle.trim() : ""}`;
  const status = <>
    {busy && <Notice>Загружаем фото…</Notice>}
    {saved && <Notice tone="good">Фото «{shortLabel[saved]}» сохранено{saved === "before" && kind === "after" ? " — следующее снимем как «После»" : ""}.</Notice>}
    {error && <Notice error>{error}</Notice>}
    {error && draft.current && <div><Button type="button" icon="refresh" onClick={() => {
      if (draft.current) void upload(draft.current);
    }}>Повторить загрузку</Button></div>}
  </>;
  const tiles = photos.map(photo => <li key={photo.id}><PhotoTile photo={photo} href={`/cabinet/photos/${photo.id}`} /></li>);

  if (compact) return <Stack>
    <ul className="photo-strip">
      <li className="photo-add photo-add-wide">
        <input id={inputId} type="file" accept="image/*" capture="environment" onChange={capture} disabled={busy}
          aria-label="Снять или выбрать фото" aria-describedby={hintId} />
        <label htmlFor={inputId}>
          {busy ? <span className="spinner" /> : <span className="camera-target"><Icon name="face" weight="duotone" /><Icon name="camera" /></span>}
          <span><b>Снять</b><small id={hintId}>{caption} · камера или галерея</small></span>
        </label>
      </li>
      {tiles}
    </ul>
    {status}
    <Disclosure summary={`Тип и ракурс · ${caption}`} icon="settings" quiet>{settings}</Disclosure>
  </Stack>;

  return <Stack>
    {settings}
    <div className="file-drop">
      <input id={inputId} type="file" accept="image/*" capture="environment" onChange={capture} disabled={busy} aria-describedby={hintId} />
      <label className="file-drop-face" htmlFor={inputId}>
        <span className="file-icon">{busy ? <span className="spinner" /> : <Icon name="camera" />}</span>
        <span><strong>Снять или выбрать фото</strong><span className="field-hint" id={hintId}>
          {`${caption} · камера или галерея, до 12 МБ`}
        </span></span>
      </label>
    </div>
    {status}
    {photos.length > 0 && <ul className="photos">{tiles}</ul>}
  </Stack>;
}
