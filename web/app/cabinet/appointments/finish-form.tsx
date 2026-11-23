"use client";

import { useState } from "react";
import { Disclosure, Field, Icon, Input, MoneyInput, Row, Section, Select } from "../../../components/ui";
import { MutationForm } from "../../../components/ui/mutation-form";
import type { FormState } from "../../../lib/practice";
import type { Photo } from "../../../lib/photo-metadata";
import { PaymentMethod } from "../payment-fields";
import { PhotoCapture } from "./photo-capture";
import { Term } from "../../../components/ui/term";

export type BatchChoice = { id: string; name: string; series: string; quantity: string; unit: string };

const number = (value: string) => {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
};
const sum = (value: number) => value.toLocaleString("ru-RU") + " сум";
const windows = [["3-4", "через 3–4 недели"], ["custom", "точная дата"], ["", "не планируем"]] as const;

/* Закрытие приёма — один экран, как в книге (глава screen-close): что сделали, партия с клетками и счётчиком,
   оплата с переключателем аванса, следующий этап чипами, итог и «Завершить» у нижнего края. */
export function FinishForm({ save, appointmentId, requestKey, service, price, batches, photos, advance, advanceValue, aside }: {
  save: (state: FormState, data: FormData) => Promise<FormState>;
  appointmentId: string; requestKey: string; service: string; price: string; batches: BatchChoice[];
  photos: Photo[]; advance: string; advanceValue: string;
  /** Справа на ноутбуке под итогом (прошлый визит, заметки); на телефоне — после формы. */
  aside?: React.ReactNode;
}) {
  const [uploading, setUploading] = useState(false);
  const [serviceName, setServiceName] = useState(service);
  // Раскрыто сразу, только если цену или услугу надо ввести; дальше открытием управляет пользователь.
  const [editOpen] = useState(() => !number(price) || !service);
  const [batch, setBatch] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [nextWindow, setNextWindow] = useState("");
  const [useAdvance, setUseAdvance] = useState(false);
  const [amounts, setAmounts] = useState({ price, discount: "", received: "" });
  const available = number(advanceValue);
  const due = Math.max(0, number(amounts.price) - number(amounts.discount));
  const received = number(amounts.received);
  // Сервер принимает из аванса ровно остаток к оплате в пределах аванса — переключатель считает эту сумму сам.
  const suggested = Math.min(available, Math.max(due - received, 0));
  const fromAdvance = useAdvance ? suggested : 0;
  const rest = due - fromAdvance - received;
  const update = (key: keyof typeof amounts) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setAmounts(current => ({ ...current, [key]: event.target.value }));
  const chosen = batches.find(item => item.id === batch);
  const left = chosen ? Math.max(0, Math.floor(Number(chosen.quantity))) : 0;
  const used = Math.max(0, Math.floor(Number(quantity) || 0));
  const discountWrong = number(amounts.discount) > number(amounts.price);
  const step = (delta: number) => setQuantity(String(Math.min(Math.max(1, used + delta), left || 1)));

  const priced = number(amounts.price) > 0;
  return <Section title="Закрытие приёма" id="finish" icon="check" className="close-card">
      <MutationForm save={save} submit="Завершить" disabled={uploading} variant="primary" icon="check" dock
        before={<div className="close-total" aria-live="polite">
          <div className="close-total-main">
            <span>{rest > 0 ? "Останется долг" : rest < 0 ? "Переплата уйдёт в аванс" : "Останется аванса"}</span>
            <b className={rest > 0 ? "is-debt" : "is-advance"}>
              {rest === 0 ? sum(Math.max(available - fromAdvance, 0)) : sum(Math.abs(rest))}
            </b>
          </div>
          <small className="close-total-line">К оплате {sum(due)}{fromAdvance > 0 && ` · из аванса ${sum(fromAdvance)}`}{received > 0 && ` · получено ${sum(received)}`}</small>
          {/* Разбивка, как в книге: видна на ноутбуке в правой колонке. */}
          <dl className="close-ledger">
            <div><dt><Term name="advance">Аванс</Term> до приёма</dt><dd>{sum(available)}</dd></div>
            <div><dt>К оплате за процедуру</dt><dd>{sum(due)}</dd></div>
            <div><dt>Списать из аванса</dt><dd>{fromAdvance ? "−" + sum(fromAdvance) : sum(0)}</dd></div>
            <div><dt>Получено сегодня</dt><dd>{sum(received)}</dd></div>
          </dl>
          {uploading && <p className="note">Фото ещё загружается — кнопка станет доступна после загрузки.</p>}
        </div>}>
        <input type="hidden" name="key" value={requestKey} />

        <div className="close-main">
        <div className="form-group">
          <h3>Что сделали</h3>
          <div className="svc-sum">
            <Icon name="sparkle" />
            <div><b>{serviceName || "Услуга не указана"}</b>
              <small>{priced ? `Цена ${sum(number(amounts.price))}` : "Цена не указана"}{number(amounts.discount) > 0 && ` · скидка ${sum(number(amounts.discount))}`}</small></div>
          </div>
          <Disclosure summary="Изменить услугу или цену" icon="edit" quiet open={editOpen}>
            <div className="svc-card">
              <Input label="Услуга" name="service" value={serviceName} onChange={event => setServiceName(event.target.value)} maxLength={160} required />
              <Row>
                <MoneyInput label="Цена, сум" name="price" required value={amounts.price} onChange={update("price")} />
                <MoneyInput label="Скидка, сум" name="discount" value={amounts.discount} onChange={update("discount")} placeholder="0"
                  aria-invalid={discountWrong || undefined} />
              </Row>
            </div>
          </Disclosure>
          {discountWrong && <p className="field-hint field-error" role="alert">Скидка больше цены.</p>}
        </div>

        <div className="form-group">
          <h3><span>Препарат и <Term name="batch">партия</Term></span></h3>
          {/* Настоящий список прозрачен поверх карточки: свой выбор (меню или лист снизу), клавиатура и тесты работают как с обычным полем. */}
          <Select wrap={chosen ? "batch-pick is-chosen" : "batch-pick"} name="batch" aria-label="Партия" value={batch}
            onChange={event => { setBatch(event.target.value); setQuantity("1"); }} disabled={!batches.length}
            face={<>
              <span className="batch-letter" aria-hidden="true">{chosen ? chosen.series.slice(0, 2) : <Icon name="syringe" />}</span>
              <span className="batch-pick-text" aria-hidden="true">
                <b>{chosen ? `${chosen.name} · партия ${chosen.series}` : batches.length ? "Без препарата" : "Партий с остатком нет"}</b>
                <small>{chosen ? `Осталось ${chosen.quantity} (${chosen.unit})` : batches.length ? "Выбрать партию" : "Приход — в разделе «Препараты»"}</small>
              </span>
              {chosen && <span className="cells" aria-hidden="true">
                {Array.from({ length: Math.min(left, 10) }, (_, index) => <i key={index} className={index < used ? "used" : undefined} />)}
                {left > 10 && <span className="more">+{left - 10}</span>}
              </span>}
              {batches.length > 0 && <Icon name="chevron-down" className="batch-pick-chev" />}
            </>}>
            <option value="">Без препарата</option>
            {batches.map(item => <option key={item.id} value={item.id}>
              {item.name} · Партия {item.series} · {item.quantity} ({item.unit})
            </option>)}
          </Select>
          {!batches.length && <p className="field-hint"><a href="/cabinet/stock">Открыть «Препараты»</a></p>}
          {chosen && <div className="stepper-row">
            <span className="stepper-label" id="used-label">Израсходовано</span>
            <div className="stepper" role="group" aria-labelledby="used-label">
              <button type="button" aria-label="Меньше" onClick={() => step(-1)} disabled={used <= 1}><Icon name="minus" /></button>
              <input type="number" name="quantity" min={1} max={left || 100000} inputMode="numeric" required
                aria-label="Количество из партии" value={quantity} onChange={event => setQuantity(event.target.value)} />
              <button type="button" aria-label="Больше" onClick={() => step(1)} disabled={left > 0 && used >= left}><Icon name="plus" /></button>
            </div>
            <span className="stepper-unit">{chosen.unit}</span>
          </div>}
        </div>

        <div className="form-group">
          <h3>Оплата</h3>
          {available > 0 ? <button type="button" role="switch" aria-checked={useAdvance} className="switch-row"
            onClick={() => setUseAdvance(value => !value)} disabled={suggested === 0 && !useAdvance}>
            <span className="switch-text"><b>{suggested > 0 ? `Списать ${sum(suggested)} из аванса` : "Списать из аванса"}</b>
              <small>{suggested > 0 ? `В авансе ${advance}` : "Всё оплачено — из аванса списывать нечего"}</small></span>
            <span className="switch" aria-hidden="true"><i /></span>
          </button> : <p className="field-hint">Аванса у клиента нет.</p>}
          <input type="hidden" name="advance" value={fromAdvance ? String(fromAdvance) : ""} />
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
          <h3>Следующий этап</h3>
          <p className="field-label-row"><Term name="window">Окно</Term> следующей процедуры</p>
          <div className="chips" role="radiogroup" aria-label="Окно следующей процедуры">
            {windows.map(([value, label]) => <button key={label} type="button" role="radio" aria-checked={nextWindow === value}
              className="chip" onClick={() => setNextWindow(value)}>{label}</button>)}
          </div>
          {/* Скрытый список держит значение для отправки формы и для тестов; на экране — чипы выше. */}
          <select className="visually-hidden" name="nextWindow" aria-label="Следующий этап" tabIndex={-1} value={nextWindow}
            onChange={event => setNextWindow(event.target.value)}>
            <option value="">Без окна</option>
            <option value="3-4">Через 3–4 недели</option>
            <option value="custom">Указать диапазон</option>
          </select>
          {nextWindow === "3-4" && <div className="window-note">
            <Icon name="clock" />
            <p><b>Через 3–4 недели, примерно.</b> Договорённость появится на экране «Сегодня», когда окно откроется.</p>
          </div>}
          {nextWindow === "custom" && <Row>
            <Input label="Окно с" type="date" name="from" required />
            <Input label="Окно по" type="date" name="to" required />
          </Row>}
          <Field label="О чём договорились дальше" hint={<><Term name="agreement">Договорённость</Term> появится на «Сегодня» в свой срок.</>}><textarea name="agreement" rows={2} maxLength={1000} placeholder="Например, написать о следующей процедуре" /></Field>
          <Disclosure summary="Заметка о приёме" icon="edit" quiet>
            <Field label="Заметка о приёме"><textarea name="notes" maxLength={1000} /></Field>
          </Disclosure>
        </div>

        {/* Фото — полосой в конце, как в книге: «до» снимают в начале приёма, «после» — перед «Завершить». */}
        <section className="form-group" aria-label="Фото текущего приёма">
          <h3>Фото</h3>
          <PhotoCapture appointmentId={appointmentId} initialPhotos={photos} onBusy={setUploading} compact />
        </section>
        </div>
        {aside && <div className="close-side">{aside}</div>}
      </MutationForm>
    </Section>;
}
