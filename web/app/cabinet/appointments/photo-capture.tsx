"use client";

import { useId, useState, type ChangeEvent } from "react";
import { Disclosure, Field, Icon, Input, Notice, Row, Select, Stack } from "../../../components/ui";
import { PhotoTile } from "../../../components/ui/photo-tile";
import { isSupportedPhotoType, photoLabels, type Photo, type PhotoKind } from "../../../lib/photo-metadata";
import { usePhotoUpload, type PhotoUploadPhase } from "./use-photo-upload";
import { PhotoUploadProblem } from "./photo-upload-problem";
import { toast } from "../../../components/ui/toast";

async function browserPhoto(file: File): Promise<Blob> {
  if (isSupportedPhotoType(file.type)) return file;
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

export function PhotoCapture({ appointmentId, initial = "before", initialPhotos, onPhase, compact = false }: {
  appointmentId: string; initial?: PhotoKind; initialPhotos: Photo[]; onPhase?: (phase: PhotoUploadPhase) => void;
  /** Полоса: плитка «добавить» и миниатюры в один ряд, тип и ракурс — в раскрытии (экран закрытия приёма). */
  compact?: boolean;
}) {
  // После перезагрузки: если «До» уже снято, следующий снимок по умолчанию — «После» (критик-косметолог, круг 3).
  const [kind, setKind] = useState<PhotoKind>(() => initial === "before" && initialPhotos.some(photo => photo.kind === "before") ? "after" : initial);
  const [angle, setAngle] = useState("");
  const [added, setAdded] = useState<Photo[]>([]);
  const [saved, setSaved] = useState<PhotoKind | null>(null);
  const upload = usePhotoUpload(appointmentId, ready => {
    setAdded(list => [...list, ready]);
    setSaved(ready.kind);
    if (ready.kind === "before") setKind("after");
    toast(`Фото «${shortLabel[ready.kind]}» сохранено`);
  }, onPhase);
  const busy = upload.phase === "uploading";
  const locked = upload.phase !== "idle";
  const inputId = useId();
  const hintId = inputId + "-hint";

  function capture(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || locked) return;
    setSaved(null);
    upload.start({ kind, angle: angle.trim() }, () => browserPhoto(file));
  }

  const photos = initialPhotos.concat(added.filter(photo => !initialPhotos.some(existing => existing.id === photo.id)));
  const settings = <Row>
    <Field label="Тип фото"><Select value={kind} onChange={event => setKind(event.target.value as PhotoKind)} disabled={locked}>
      {Object.entries(photoLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
    </Select></Field>
    <Input label="Ракурс" value={angle} onChange={event => setAngle(event.target.value)} maxLength={80} disabled={locked} placeholder="Например, анфас"
      onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }} />
  </Row>;
  const caption = `${photoLabels[kind]}${angle.trim() ? " · " + angle.trim() : ""}`;
  const status = <>
    {busy && <Notice>Загружаем фото…</Notice>}
    {saved && <Notice tone="good">Фото «{shortLabel[saved]}» сохранено{saved === "before" && kind === "after" ? " — следующее снимем как «После»" : ""}.</Notice>}
    <PhotoUploadProblem error={upload.error} retry={upload.phase === "retry" ? upload.retry : undefined} discard={upload.discard} />
  </>;
  const tiles = photos.map(photo => <li key={photo.id}><PhotoTile photo={photo} href={`/cabinet/photos/${photo.id}`} /></li>);

  if (compact) return <Stack>
    <ul className="photo-strip">
      <li className="photo-add photo-add-wide">
        <input id={inputId} type="file" accept="image/*" capture="environment" onChange={capture} disabled={locked}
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
      <input id={inputId} type="file" accept="image/*" capture="environment" onChange={capture} disabled={locked} aria-describedby={hintId} />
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
