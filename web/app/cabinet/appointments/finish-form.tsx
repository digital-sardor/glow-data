"use client";

import { useEffect, useRef, useState } from "react";
import { ActionLink, Disclosure, Field, Icon, Input, MoneyInput, Row, Section, Select } from "../../../components/ui";
import { MutationForm } from "../../../components/ui/mutation-form";
import type { FormState } from "../../../lib/practice";
import type { Photo } from "../../../lib/photo-metadata";
import { PaymentMethod, type PaymentMethodValue } from "../payment-fields";
import { draftGeneration, draftKey, restoreCloseDraft, saveCloseDraft, type CloseDraft } from "./close-draft";
import layout from "./visit-layout.module.css";
import { PhotoOptions } from "./photo-options";
import type { PhotoUploadPhase } from "./use-photo-upload";
import { Term } from "../../../components/ui/term";
import { OnceHint } from "../../../components/ui/once-hint";
import { draftMilli, formatQty, unitOf } from "../../../features/stock2/quantity";
import { FractionalUse } from "../../../features/stock2/fractional-use";
import { useCan } from "../../../features/tier/client";
import { VisitEditorContext, type VisitPreset } from "../../../features/services/visit-context";
import { fullNumber } from "../../../lib/money-format";

export type BatchChoice = { productId: string; id: string; name: string; series: string; quantity: string; unit: string; cost: string };


const number = (value: string) => {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
};
// Минус — знаком «−», не дефисом.
const sum = (value: number) => fullNumber(value) + " сум"; // минус — «−», не дефис
const windows = [["2", "через 2 недели"], ["3-4", "через 3–4 недели"], ["custom", "точная дата"], ["", "не планируем"]] as const;

/* Закрытие приёма — один экран, как в книге (глава screen-close): что сделали, партия с клетками и счётчиком,
   оплата с переключателем аванса, следующий этап чипами, итог и «Завершить» у нижнего края. */
/** Приём закрыт — черновик формы больше не нужен (находка U № 8). */
export function ClearCloseDraft({ cabinetId, appointmentId }: { cabinetId: string; appointmentId: string }) {
  useEffect(() => { try { localStorage.removeItem(draftKey(cabinetId, appointmentId)); } catch { /* закрытый режим */ } }, [cabinetId, appointmentId]);
  return null;
}

export function FinishForm({ save, cabinetId, appointmentId, requestKey, service, price, pricedServices, batches, photos, advance, advanceValue, aside, fields, discountField, sideTools, photoTools, initialPreset, norms, back, early }: {
  save: (state: FormState, data: FormData) => Promise<FormState>;
  norms: Record<string, { product: string; milli: number }>;
  pricedServices: string[];
  cabinetId: string; appointmentId: string; requestKey: string; service: string; price: string; batches: BatchChoice[];
  photos: Photo[]; advance: string; advanceValue: string;
  /** Справа на ноутбуке под итогом (прошлый визит, заметки); на телефоне — после формы. */
  aside?: React.ReactNode;
  fields?: React.ReactNode;
  discountField?: React.ReactNode;
  sideTools?: React.ReactNode;
  photoTools?: React.ReactNode;
  initialPreset?: VisitPreset | null;
  back: string;
  /** Запись ещё не наступила — день записи словами («27 ноября»): закрыть можно только с подтверждением (T3-03). */
  early?: string;
}) {
  const fractional = useCan("stock2");
  const [earlyOk, setEarlyOk] = useState(false);
  const [overOk, setOverOk] = useState(false);
  const [photoPhase, setPhotoPhase] = useState<PhotoUploadPhase>("idle");
  const initialService = initialPreset?.service ?? service;
  const initialPrice = initialPreset?.price ?? price;
  const initialBatch = initialPreset?.batch ?? "";
  const initialQuantity = initialPreset?.quantity ?? "";
  const [serviceName, setServiceName] = useState(initialService);
  // Раскрыто сразу, только если цену или услугу надо ввести; дальше открытием управляет пользователь.
  const [editOpen, setEditOpen] = useState(() => !number(initialPrice) || !initialService);
  const [batch, setBatch] = useState(initialBatch);
  const [quantity, setQuantity] = useState(initialQuantity);
  const [nextWindow, setNextWindow] = useState("");
  const [useAdvance, setUseAdvance] = useState(false);
  const [method, setMethod] = useState<PaymentMethodValue>("cash");
  const [amounts, setAmounts] = useState({ price: initialPrice, discount: "", received: "" });
  const [agreement, setAgreement] = useState("");
  const [notes, setNotes] = useState("");
  const [range, setRange] = useState({ from: "", to: "" });
  const [freeOk, setFreeOk] = useState(false);
  const [restored, setRestored] = useState(false);
  const [draftReady, setDraftReady] = useState(false);
  const generation = useRef<string | null>(null);
  const storageKey = draftKey(cabinetId, appointmentId);

  function normFor(service: string, batchId: string) {
    const norm = Object.hasOwn(norms, service) ? norms[service] : undefined;
    return norm && batches.find(item => item.id === batchId)?.productId === norm.product &&
      (fractional || norm.milli % 1000 === 0) ? norm.milli : undefined;
  }
  function defaultQuantity(service: string, batchId: string) {
    const norm = normFor(service, batchId);
    return norm ? formatQty(norm).replace(/\s/g, "") : "";
  }
  // Черновик (находка U № 8): всё введённое живёт в браузере, на 24 часа, чтобы звонок или перезагрузка не стирали форму.
  useEffect(() => {
    try {
      generation.current = draftGeneration(localStorage);
      const d = restoreCloseDraft(localStorage, storageKey);
      if (d) {
        setEditOpen(!number(d.amounts.price) || !d.serviceName);
        setServiceName(d.serviceName);
        setAmounts(d.amounts);
        setMethod(d.method === "transfer" || d.method === "card" ? d.method : "cash");
        setBatch(d.batch);
        setQuantity(!d.quantityVersion && d.quantity === "1" ? defaultQuantity(d.serviceName, d.batch) : d.quantity.replace(".", ","));
        setNextWindow(d.nextWindow);
        setUseAdvance(d.useAdvance);
        setAgreement(d.agreement);
        setNotes(d.notes);
        setRange({ from: d.from, to: d.to });
        setFreeOk(d.freeOk);
        setRestored(true);
      }
    } catch { /* повреждённый черновик — начинаем с чистой формы */ }
    setDraftReady(true);
    // Только при открытии экрана.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);
  useEffect(() => {
    if (!draftReady) return;
    const d: CloseDraft = { quantityVersion: 2, serviceName, amounts, batch, quantity, method, nextWindow, useAdvance, agreement, notes, from: range.from, to: range.to, freeOk };
    const touched = serviceName !== initialService || amounts.price !== initialPrice || amounts.discount || amounts.received
      || batch !== initialBatch || quantity !== initialQuantity || nextWindow
      || method !== "cash" || useAdvance || agreement || notes || range.from || range.to || freeOk;
    try {
      if (touched) saveCloseDraft(localStorage, storageKey, d, generation.current);
      else if (generation.current === draftGeneration(localStorage)) localStorage.removeItem(storageKey);
    } catch { /* закрытый режим */ }
  }, [draftReady, storageKey, serviceName, amounts, batch, quantity, method, nextWindow, useAdvance, agreement, notes, range, freeOk, initialService, initialPrice, initialBatch, initialQuantity]);
  function resetDraft() {
    try { if (generation.current === draftGeneration(localStorage)) localStorage.removeItem(storageKey); } catch { /* закрытый режим */ }
    setServiceName(initialService); setAmounts({ price: initialPrice, discount: "", received: "" });
    setBatch(initialBatch); setQuantity(initialQuantity); setNextWindow("");
    setUseAdvance(false); setAgreement(""); setNotes(""); setRange({ from: "", to: "" }); setFreeOk(false); setRestored(false);
    setMethod("cash"); setOverOk(false); setEarlyOk(false);
    setEditOpen(!number(initialPrice) || !initialService);
  }
  function applyPreset(preset: VisitPreset) {
    if (preset.service !== undefined) setServiceName(preset.service);
    const price = preset.price;
    if (price !== undefined) setAmounts(current => ({ ...current, price }));
    if (preset.batch !== undefined) setBatch(preset.batch);
    if (preset.quantity !== undefined) setQuantity(preset.quantity);
    if (preset.range) {
      setNextWindow("custom");
      setRange(preset.range);
    }
  }

  const available = number(advanceValue);
  const due = Math.max(0, number(amounts.price) - number(amounts.discount));
  const received = number(amounts.received);
  // Учёт всегда гасит долг авансом (баланс клиента — платежи минус начисления), поэтому форма показывает то же самое:
  // из аванса уходит остаток к оплате в пределах аванса (находка T1 № 1 — переключатель обещал другой долг).
  const suggested = Math.min(available, Math.max(due - received, 0));
  const fromAdvance = suggested;
  const rest = due - fromAdvance - received;
  const update = (key: keyof typeof amounts) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setAmounts(current => ({ ...current, [key]: event.target.value }));
  const chosen = batches.find(item => item.id === batch);
  const unavailableBatch = Boolean(batch && !chosen);
  const left = chosen ? Math.max(0, Math.floor(Number(chosen.quantity))) : 0;
  const entered = (draftMilli(quantity) ?? 0) / 1000;
  const hasPayment = amounts.received.trim() !== "";
  const used = Number.isFinite(entered) && entered > 0 ? (fractional ? entered : Math.floor(entered)) : 0;
  const cost = Math.round(Number(chosen?.cost ?? 0) * used);
  const discountWrong = number(amounts.discount) > number(amounts.price);
  const step = (delta: number) => setQuantity(String(Math.min(Math.max(1, used + delta), left || 1)));

  const priced = number(amounts.price) > 0;
  const needsCustomPrice = serviceName.trim() && !amounts.price.trim() && !pricedServices.includes(serviceName.trim().toLowerCase());
  // Цена 0 — не ошибка, но частая опечатка (находка U № 3): просим подтвердить, что приём бесплатный.
  const free = amounts.price.trim() !== "" && amounts.price.replace(/\s/g, "") !== "" && Number(amounts.price.replace(/\s/g, "")) === 0;
  const editor = { service: serviceName, discount: amounts.discount, batch, quantity, apply: applyPreset };
  return <Section title="Закрытие приёма" id="finish" icon="clipboard" className={`close-card ${layout.editor}`}>
      <MutationForm save={save} submit="Завершить" feedback="visit" disabled={photoPhase !== "idle" || unavailableBatch} variant="primary" icon="check" dock
        before={<div className="close-total" aria-live="polite">
          <div className="close-total-main">
            <span>{rest > 0 ? (hasPayment ? "Останется долг" : "К оплате") : rest < 0 ? "Переплата уйдёт в аванс" : "Останется аванса"}</span>
            <b className={rest > 0 ? (hasPayment ? "is-debt" : undefined) : "is-advance"}>
              {rest === 0 ? sum(Math.max(available - fromAdvance, 0)) : sum(Math.abs(rest))}
            </b>
          </div>
          {/* Строка поясняет итог только когда в нём есть аванс или оплата; иначе «К оплате» повторяло бы ту же сумму (критик F). */}
          {(fromAdvance > 0 || received > 0) && <small className="close-total-line">К оплате {sum(due)}{fromAdvance > 0 && ` · из аванса ${sum(fromAdvance)}`}{received > 0 && ` · получено ${sum(received)}`}</small>}
          {/* Разбивка, как в книге: видна на ноутбуке в правой колонке. */}
          <dl className="close-ledger">
            <div><dt><Term name="advance">Аванс</Term> до приёма</dt><dd>{sum(available)}</dd></div>
            <div><dt>К оплате за процедуру</dt><dd>{sum(due)}</dd></div>
            <div><dt>Списать из аванса</dt><dd>{fromAdvance ? "−" + sum(fromAdvance) : sum(0)}</dd></div>
          </dl>
          {unavailableBatch && <ActionLink href="#visit-batch" size="sm" variant="quiet">Проверить партию</ActionLink>}
          {photoPhase === "uploading" && <p className="note">Фото ещё загружается — кнопка станет доступна после загрузки.</p>}
          {photoPhase === "retry" && <ActionLink href="#photo-upload-recovery" size="sm" variant="quiet">Завершить загрузку фото</ActionLink>}
        </div>}>
        <div className={layout.tools}><VisitEditorContext.Provider value={editor}>{sideTools}</VisitEditorContext.Provider></div>
        <input type="hidden" name="key" value={requestKey} />
        {restored && <p className="draft-note" role="status"><Icon name="refresh" />Вернули несохранённые данные этого приёма.
          <button type="button" className="link-btn" onClick={resetDraft}>Начать заново</button></p>}

        <div className="close-main">
        {/* Чистовик (A-043): фото первым блоком — «до» снимают до процедуры. После «до» полоса сама переходит на «после». */}
        <section id="visit-photos" className="form-group form-group-first" aria-label="Фото текущего приёма">
          <h3>Фото</h3>
          <PhotoOptions advanced={photoTools} appointmentId={appointmentId} initialPhotos={photos} onPhase={setPhotoPhase} compact />
        </section>
        <VisitEditorContext.Provider value={editor}>{fields}</VisitEditorContext.Provider>
        {early && <div className="refund-warn" role="alert">
          <p><Icon name="info" /><span><b>Запись на {early} ещё не наступила.</b> Если приём был сегодня, отметьте это — визит запишется сегодняшним днём. Иначе перенесите запись.</span></p>
          <label className="check-row"><input type="checkbox" name="confirmEarly" required checked={earlyOk} onChange={event => setEarlyOk(event.target.checked)} />
            Да, приём был сегодня</label>
        </div>}
        <div className="form-group">
          <h3>Что сделали</h3>
          <div className="svc-sum">
            <Icon name="sparkle" />
            <div><b>{serviceName || "Услуга не указана"}</b>
              <small>{priced || free ? `Цена ${sum(number(amounts.price))}` : "Цена не указана"}{number(amounts.discount) > 0 && ` · скидка ${sum(number(amounts.discount))}`}</small></div>
          </div>
          {needsCustomPrice && <p className="field-hint field-warn" role="status"><Icon name="warn" />Услуга не из прайса — укажите цену</p>}
          <Disclosure summary="Изменить услугу или цену" icon="edit" quiet open={editOpen}>
            <div className="svc-card">
              <Input label="Услуга" name="service" value={serviceName} onChange={event => { setServiceName(event.target.value); setQuantity(defaultQuantity(event.target.value, batch)); }} maxLength={160} required />
              <Row>
                <MoneyInput label="Цена, сум" name="price" required value={amounts.price} onChange={update("price")} />
                <MoneyInput label="Скидка, сум" name="discount" value={amounts.discount} onChange={update("discount")} placeholder="0"
                  aria-invalid={discountWrong || undefined} />
              </Row>
              <VisitEditorContext.Provider value={editor}>{discountField}</VisitEditorContext.Provider>
            </div>
          </Disclosure>
          {discountWrong && <p className="field-hint field-error" role="alert">Скидка больше цены.</p>}
          {free && <div className="refund-warn" role="alert">
            <p><Icon name="info" /><b>Цена 0 сум — приём бесплатный?</b> Если цену просто забыли, укажите её выше.</p>
            <label className="check-row"><input type="checkbox" name="confirmFree" required checked={freeOk} onChange={event => setFreeOk(event.target.checked)} />
              Да, приём бесплатный</label>
          </div>}
        </div>


        <div className="form-group" id="visit-batch">
          <h3><span>Препарат и <Term name="batch">партия</Term></span></h3>
          {batches.length > 0 && <OnceHint id="batch">Выберите, из какой упаковки вы работали. Так нужное количество спишется со склада.</OnceHint>}
          {/* Настоящий список прозрачен поверх карточки: свой выбор (меню или лист снизу), клавиатура и тесты работают как с обычным полем. */}
          <Select wrap={chosen ? "batch-pick is-chosen" : "batch-pick"} name="batch" aria-label="Партия" value={batch}
            onChange={event => { setBatch(event.target.value); setQuantity(defaultQuantity(serviceName, event.target.value)); }}
            disabled={!batches.length && !unavailableBatch} aria-invalid={unavailableBatch || undefined}
            aria-describedby={unavailableBatch ? "visit-batch-warning" : undefined}
            face={<>
              <span className="batch-letter" aria-hidden="true">{chosen ? chosen.series.slice(0, 2) : <Icon name="syringe" />}</span>
              <span className="batch-pick-text" aria-hidden="true">
                <b>{chosen ? `${chosen.name} · партия ${chosen.series}` : unavailableBatch ? "Партия недоступна" : batches.length ? "Без препарата" : "Партий с остатком нет"}</b>
                <small>{chosen ? `В наличии ${formatQty(Math.round(Number(chosen.quantity) * 1000), chosen.unit)} · после списания ${formatQty(Math.max(0, Math.round((Number(chosen.quantity) - used) * 1000)), chosen.unit)}` : batches.length || unavailableBatch ? "Выбрать партию" : "Приход — в разделе «Препараты»"}</small>
              </span>
              {chosen && !fractional && <span className="cells" aria-hidden="true">
                {Array.from({ length: Math.min(left, 10) }, (_, index) => <i key={index} className={index < used ? "used" : undefined} />)}
                {left > 10 && <span className="more">+{left - 10}</span>}
              </span>}
              {(batches.length > 0 || unavailableBatch) && <Icon name="chevron-down" className="batch-pick-chev" />}
            </>}>
            <option value="">Без препарата</option>
            {unavailableBatch && <option value={batch} disabled>Партия недоступна</option>}
            {batches.map(item => <option key={item.id} value={item.id}>
              {item.name} · Партия {item.series} · {formatQty(Math.round(Number(item.quantity) * 1000), item.unit)}
            </option>)}
          </Select>
          {unavailableBatch && <p id="visit-batch-warning" className="field-hint field-warn" role="status">
            <Icon name="warn" />Партия из черновика больше недоступна. Выберите другую или укажите «Без препарата», если препарат не использовали.
          </p>}
          {!batches.length && !unavailableBatch && <p className="field-hint"><a className="btn btn-quiet" href="/cabinet/stock">Открыть «Препараты»</a></p>}
          {chosen && fractional && <FractionalUse batch={chosen} batches={batches} quantity={quantity} onChange={setQuantity} norm={normFor(serviceName, batch)} />}
          {chosen && !fractional && <div className="stepper-row">
            <span className="stepper-label" id="used-label">Израсходовано</span>
            <div className="stepper" role="group" aria-labelledby="used-label">
              <button type="button" aria-label="Меньше" onClick={() => step(-1)} disabled={used <= 1}><Icon name="minus" /></button>
              <input type="number" name="quantity" min={1} max={left || 100000} inputMode="numeric" required
                aria-label="Количество из партии" value={quantity} onChange={event => setQuantity(event.target.value)} />
              <button type="button" aria-label="Больше" onClick={() => step(1)} disabled={left > 0 && used >= left}><Icon name="plus" /></button>
            </div>
            <span className="stepper-unit">{quantity ? unitOf(used, chosen.unit) : chosen.unit}</span>
          </div>}
          {/* Мягкое предупреждение (P3, критик-косметолог): цена ниже стоимости препарата — чаще ошибка в цене или количестве. Не запрещает. */}
          {chosen && priced && due < cost && <p className="field-hint field-warn" role="status"><Icon name="warn" />
            Цена {sum(due)} ниже стоимости препарата {sum(cost)}. Проверьте цену и количество.</p>}
        </div>

        <div className="form-group">
          <h3>Оплата</h3>
          {available > 0 ? <p className="advance-line"><Icon name="advance" />
            <span>{fromAdvance > 0 ? <>Из аванса спишется <b>{sum(fromAdvance)}</b> · {advance} → {sum(available - fromAdvance)}</> : <>Аванс {advance}. Для этой процедуры он не используется.</>}</span></p>
            : <p className="field-hint">Аванса у клиента нет.</p>}
          <input type="hidden" name="advance" value={fromAdvance ? String(fromAdvance) : ""} />
          <Row>
            <MoneyInput label="Получено сейчас, сум" name="received" value={amounts.received} onChange={update("received")} placeholder="0" />
            <PaymentMethod value={method} onChange={setMethod} />
          </Row>
          {/* Переплата крупнее цены и больше миллиона — частая опечатка (лишний ноль, T3-04): просим подтвердить. */}
          {received - due >= 1_000_000 && received > 2 * due && <div className="refund-warn" role="alert">
            <p><Icon name="info" /><span><b>Получено на {sum(received - due)} больше цены.</b> Излишек уйдёт клиенту в аванс. Проверьте, нет ли лишнего нуля.</span></p>
            <label className="check-row"><input type="checkbox" name="confirmOver" required checked={overOk} onChange={event => setOverOk(event.target.checked)} />
              Да, излишек — в аванс</label>
          </div>}
          {due - fromAdvance > 0 && received === 0 && <div className="quick">
            <button type="button" className="chip" onClick={() => setAmounts(current => ({ ...current, received: String(due - fromAdvance) }))}>
              <Icon name="cash" />{fromAdvance > 0 ? "Остальное получено" : "Получено всё"}: {sum(due - fromAdvance)}
            </button>
          </div>}
        </div>

        <div className="form-group">
          <h3>Следующий этап</h3>
          <p className="field-label-row"><Term name="window">Окно</Term> следующей процедуры</p>
          <OnceHint id="window">Когда примерно ждать клиента снова. Приложение само напомнит вам написать ему.</OnceHint>
          <div className="chips" role="radiogroup" aria-label="Окно следующей процедуры">
            {windows.map(([value, label]) => <button key={label} type="button" role="radio" aria-checked={nextWindow === value}
              className="chip" onClick={() => setNextWindow(value)}>{label}</button>)}
          </div>
          {/* Скрытый список держит значение для отправки формы и для тестов; на экране — чипы выше. */}
          <select className="visually-hidden" name="nextWindow" aria-label="Следующий этап" tabIndex={-1} value={nextWindow}
            onChange={event => setNextWindow(event.target.value)}>
            <option value="">Без окна</option>
            <option value="2">Через 2 недели</option>
            <option value="3-4">Через 3–4 недели</option>
            <option value="custom">Указать диапазон</option>
          </select>
          {(nextWindow === "3-4" || nextWindow === "2") && <div className="window-note">
            <Icon name="clock" />
            <p><b>{nextWindow === "2" ? "Через 2 недели" : "Через 3–4 недели"}, примерно.</b> Договорённость появится на экране «Сегодня», когда окно откроется.</p>
          </div>}
          {nextWindow === "custom" && <Row>
            <Input label="Окно с" type="date" name="from" required value={range.from} onChange={event => setRange(r => ({ ...r, from: event.target.value }))} />
            <Input label="Окно по" type="date" name="to" required value={range.to} onChange={event => setRange(r => ({ ...r, to: event.target.value }))} />
          </Row>}
          <Field label="О чём договорились дальше" hint={<><Term name="agreement">Договорённость</Term> появится на «Сегодня» в свой срок.</>}><textarea name="agreement" rows={2} maxLength={1000} placeholder="Например, написать о следующей процедуре"
            value={agreement} onChange={event => setAgreement(event.target.value)} /></Field>
          <Disclosure summary="Заметка о приёме" icon="edit" quiet open={notes !== "" || undefined}>
            <Field label="Заметка о приёме"><textarea name="notes" maxLength={1000} value={notes} onChange={event => setNotes(event.target.value)} /></Field>
          </Disclosure>
        </div>
        </div>
        {aside && <div className="close-side">{aside}</div>}
      </MutationForm>
    </Section>;
}
