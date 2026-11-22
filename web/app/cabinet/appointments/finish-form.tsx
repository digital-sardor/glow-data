"use client";

import { useState } from "react";
import { Field, Input, Row, Section, Stack } from "../../../components/ui";
import { MutationForm } from "../../../components/ui/mutation-form";
import type { FormState } from "../../../lib/practice";
import type { Photo } from "../../../lib/photo-metadata";
import { PaymentMethod } from "../payment-fields";
import { PhotoCapture } from "./photo-capture";

export type BatchChoice = { id: string; name: string; series: string; quantity: string; unit: string };

export function FinishForm({ save, appointmentId, requestKey, service, price, batches, photos, advance }: {
  save: (state: FormState, data: FormData) => Promise<FormState>;
  appointmentId: string; requestKey: string; service: string; price: string; batches: BatchChoice[];
  photos: Photo[]; advance: string;
}) {
  const [uploading, setUploading] = useState(false);
  const [batch, setBatch] = useState("");
  const [nextWindow, setNextWindow] = useState("");
  return <Stack>
    <Section title="Фото текущего приёма">
      <PhotoCapture appointmentId={appointmentId} initialPhotos={photos} onBusy={setUploading} />
    </Section>
    <Section title="Закрытие приёма" id="finish">
      <MutationForm save={save} submit="Завершить" disabled={uploading}>
        <input type="hidden" name="key" value={requestKey} />
        <Input label="Что сделали" name="service" defaultValue={service} maxLength={160} required />
        <Row>
          <Input label="Цена, сум" type="number" name="price" min={0} defaultValue={price} required />
          <Input label="Скидка, сум" type="number" name="discount" min={0} />
        </Row>
        <Field label="Партия"><select name="batch" value={batch} onChange={event => setBatch(event.target.value)}>
          <option value="">Без препарата</option>
          {batches.map(item => <option key={item.id} value={item.id}>
            {item.name} · Партия {item.series} · {item.quantity} ({item.unit})
          </option>)}
        </select></Field>
        {batch && <Input label="Количество из партии" type="number" name="quantity" min={1} defaultValue={1} max={100000} required />}
        <p>Доступный аванс <strong>{advance}</strong></p>
        <Input label="Зачесть из аванса, сум" type="number" name="advance" min={0} aria-describedby="advance-rule" />
        <p id="advance-rule">Аванс покрывает сумму, оставшуюся после оплаты, в пределах доступного остатка.</p>
        <Row>
          <Input label="Получено сейчас, сум" type="number" name="received" min={0} />
          <PaymentMethod />
        </Row>
        <Field label="Заметка о приёме"><textarea name="notes" maxLength={1000} /></Field>
        <Field label="Следующий этап"><select name="nextWindow" value={nextWindow} onChange={event => setNextWindow(event.target.value)}>
          <option value="">Без окна</option>
          <option value="3-4">Через 3–4 недели</option>
          <option value="custom">Указать диапазон</option>
        </select></Field>
        {nextWindow === "custom" && <Row>
          <Input label="Окно с" type="date" name="from" required />
          <Input label="Окно по" type="date" name="to" required />
        </Row>}
        <Field label="О чём договорились дальше"><textarea name="agreement" maxLength={1000} /></Field>
      </MutationForm>
    </Section>
  </Stack>;
}
