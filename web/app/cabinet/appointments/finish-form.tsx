"use client";

import { useState } from "react";
import { Field, Icon, Input, MoneyInput, Row, Section } from "../../../components/ui";
import { MutationForm } from "../../../components/ui/mutation-form";
import type { FormState } from "../../../lib/practice";
import type { Photo } from "../../../lib/photo-metadata";
import { PaymentMethod } from "../payment-fields";
import { PhotoCapture } from "./photo-capture";

export type BatchChoice = { id: string; name: string; series: string; quantity: string; unit: string };

const number = (value: string) => {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
};
const sum = (value: number) => value.toLocaleString("ru-RU") + " сум";

export function FinishForm({ save, appointmentId, requestKey, service, price, batches, photos, advance, advanceValue }: {
  save: (state: FormState, data: FormData) => Promise<FormState>;
  appointmentId: string; requestKey: string; service: string; price: string; batches: BatchChoice[];
  photos: Photo[]; advance: string; advanceValue: string;
}) {
  const [uploading, setUploading] = useState(false);
  const [batch, setBatch] = useState("");
  const [nextWindow, setNextWindow] = useState("");
  const [amounts, setAmounts] = useState({ price, discount: "", received: "", advance: "" });
  const available = number(advanceValue);
  const due = Math.max(0, number(amounts.price) - number(amounts.discount));
  const fromAdvance = number(amounts.advance);
  const received = number(amounts.received);
  const rest = due - fromAdvance - received;
  const suggested = Math.min(available, Math.max(due - received, 0));
  const update = (key: keyof typeof amounts) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setAmounts(current => ({ ...current, [key]: event.target.value }));
  const chosen = batches.find(item => item.id === batch);
  // Сервер принимает из аванса ровно ту сумму, что покрывает остаток к оплате: предупреждаем заранее.
  const advanceWrong = fromAdvance > 0 && fromAdvance !== suggested;

  return <>
    <Section title="Фото текущего приёма" icon="camera" description="Фото «до» лучше снять до начала процедуры.">
      <PhotoCapture appointmentId={appointmentId} initialPhotos={photos} onBusy={setUploading} />
    </Section>
    <Section title="Закрытие приёма" id="finish" icon="check" description="Всё на одном экране: услуга, препарат, оплата, следующий шаг.">
      <MutationForm save={save} submit="Завершить" disabled={uploading} variant="primary" icon="check" dock
        before={<div className="sumline" aria-live="polite">
          <div><span>К оплате</span><b>{sum(due)}</b></div>
          {fromAdvance > 0 && <div className="is-advance"><span>Из аванса</span><b>−{sum(fromAdvance)}</b></div>}
          {received > 0 && <div><span>Получено сейчас</span><b>−{sum(received)}</b></div>}
          <div className={`total ${rest > 0 ? "is-debt" : rest < 0 ? "is-advance" : ""}`}>
            <span>{rest > 0 ? "Останется долг" : rest < 0 ? "Переплата в аванс" : "Останется аванса"}</span>
            <b>{rest === 0 ? sum(Math.max(available - fromAdvance, 0)) : sum(Math.abs(rest))}</b>
          </div>
          {uploading && <p className="note">Фото ещё загружается — кнопка станет доступна после загрузки.</p>}
        </div>}>
        <input type="hidden" name="key" value={requestKey} />
        <div className="form-group">
          <h3><Icon name="sparkle" />Что сделали</h3>
          <Input label="Что сделали" name="service" defaultValue={service} maxLength={160} required />
          <Row>
            <MoneyInput label="Цена, сум" name="price" required value={amounts.price} onChange={update("price")} />
            <MoneyInput label="Скидка, сум" name="discount" value={amounts.discount} onChange={update("discount")} placeholder="0"
              aria-invalid={number(amounts.discount) > number(amounts.price) || undefined} />
          </Row>
          {number(amounts.discount) > number(amounts.price) && <p className="field-hint field-error" role="alert">Скидка больше цены.</p>}
        </div>
        <div className="form-group">
          <h3><Icon name="syringe" />Препарат и партия</h3>
          <Field label="Партия" hint={batches.length ? "Списываем из партии с ближайшим сроком, если нет причины иначе." : <>Партий с остатком нет. Приход — в разделе <a href="/cabinet/stock">«Препараты»</a>.</>}>
            <select name="batch" value={batch} onChange={event => setBatch(event.target.value)}>
              <option value="">Без препарата</option>
              {batches.map(item => <option key={item.id} value={item.id}>
                {item.name} · Партия {item.series} · {item.quantity} ({item.unit})
              </option>)}
            </select>
          </Field>
          {chosen && <Input label="Количество из партии" type="number" name="quantity" min={1} defaultValue={1} max={100000} required
            inputMode="numeric" hint={`В партии осталось ${chosen.quantity} (${chosen.unit}).`} />}
        </div>
        <div className="form-group">
          <h3><Icon name="cash" />Оплата</h3>
          <div className="spread small"><span className="muted">Доступный аванс</span><strong>{advance}</strong></div>
          <MoneyInput label="Зачесть из аванса, сум" name="advance" aria-describedby="advance-rule"
            value={amounts.advance} onChange={update("advance")} placeholder="0" aria-invalid={advanceWrong || undefined} />
          {advanceWrong && <p className="field-hint field-error" role="alert">
            {available === 0 ? "У клиента нет аванса." : suggested === 0 ? "Оплачено полностью — из аванса зачитывать нечего."
              : suggested < available ? `Зачитывается ровно остаток к оплате: ${sum(suggested)}.` : `Зачитывается весь аванс: ${sum(available)}.`}
          </p>}
          <p id="advance-rule" className="field-hint">Аванс покрывает сумму, оставшуюся после оплаты, в пределах доступного остатка.</p>
          {available > 0 && suggested > 0 && fromAdvance !== suggested && <div className="quick">
            <button type="button" className="chip" onClick={() => setAmounts(current => ({ ...current, advance: String(suggested) }))}>
              <Icon name="advance" />Зачесть {sum(suggested)}
            </button>
          </div>}
          <Row>
            <MoneyInput label="Получено сейчас, сум" name="received" value={amounts.received} onChange={update("received")} placeholder="0" />
            <PaymentMethod />
          </Row>
          {due - fromAdvance > 0 && received === 0 && <div className="quick">
            <button type="button" className="chip" onClick={() => setAmounts(current => ({ ...current, received: String(due - fromAdvance) }))}>
              <Icon name="cash" />{fromAdvance > 0 ? "Остальное получено" : "Получено всё"}: {sum(due - fromAdvance)}
            </button>
          </div>}
        </div>
        <div className="form-group">
          <h3><Icon name="window" />Следующий этап</h3>
          <Field label="Следующий этап"><select name="nextWindow" value={nextWindow} onChange={event => setNextWindow(event.target.value)}>
            <option value="">Без окна</option>
            <option value="3-4">Через 3–4 недели</option>
            <option value="custom">Указать диапазон</option>
          </select></Field>
          {nextWindow === "3-4" && <p className="field-hint">Окно примерное. Договорённость появится на экране «Сегодня».</p>}
          {nextWindow === "custom" && <Row>
            <Input label="Окно с" type="date" name="from" required />
            <Input label="Окно по" type="date" name="to" required />
          </Row>}
          <Field label="О чём договорились дальше"><textarea name="agreement" maxLength={1000} placeholder="Например, написать о следующей процедуре" /></Field>
          <Field label="Заметка о приёме"><textarea name="notes" maxLength={1000} /></Field>
        </div>
      </MutationForm>
    </Section>
  </>;
}
