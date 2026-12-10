"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useState, type KeyboardEvent } from "react";
import { Field, Icon, initials, Input, Row } from "../../components/ui";
import { DateInput, Sheet } from "../../components/ui/pickers";
import { MutationForm } from "../../components/ui/mutation-form";
import { bookingConflicts, endTime, type ScheduleRules } from "../../features/schedule/time";
import { moveTimes } from "./actions";
import { ScheduleBookingFields } from "../../features/schedule/booking-fields";
import { GapChips } from "../../features/schedule/gap-chips";
import { matchBookingService, type BookingService } from "../../features/services/booking-match";
import styles from "./booking-client.module.css";
import { browserUuid } from "../../lib/browser-uuid";
import { nameMatches } from "../../lib/translit";
import { plural } from "../../components/clients/format";
import type { FormState } from "../../lib/practice";

const HASH = "#quick-appointment";
type Busy = Awaited<ReturnType<typeof moveTimes>>;
export type Reliability = { client_id: string; attended: number; missed: number; late: number };
const monthsGen = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const longDay = (day: string) => `${Number(day.slice(8))} ${monthsGen[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;
function bookingDate(day: string) {
  const parsed = new Date(day + "T00:00:00Z");
  if (!Number.isFinite(parsed.valueOf())) return undefined;
  const weekday = new Intl.DateTimeFormat("ru-RU", { weekday: "short", timeZone: "UTC" }).format(parsed);
  return weekday[0].toUpperCase() + weekday.slice(1) + ", " + parsed.getUTCDate() + " " + monthsGen[parsed.getUTCMonth()];
}


/* Быстрая запись — одна точка входа: кнопка «Записать клиента» (в шапке на ноутбуке, внизу на телефоне)
   ведёт на #quick-appointment, и форма открывается листом снизу (на ноутбуке — окном по центру).
   Поле «Клиент» одно: при вводе видны совпадения среди клиентов (и по латинице), выбор не создаёт дубль (находка U № 1).
   Пересечение по времени и прошлая дата — предупреждения, не запрет (№ 5, № 6). */
export function QuickAppointment({ save, clients, services, day, time, client, stamp, busy, today, now = "00:00", rules, suggestedMinutes, reliability = [] }: {
  save: (state: FormState, data: FormData) => Promise<FormState>;
  clients: { id: string; name: string }[]; services: BookingService[]; rules: ScheduleRules | null; suggestedMinutes?: number;
  day: string; time: string; client?: string;
  /** Меняется после новой записи (день и число записей): лист закрывается сам. */
  stamp: string;
  busy: Busy; today: string; now?: string; reliability?: Reliability[];
}) {
  const [open, setOpen] = useState(false);
  const search = useSearchParams().toString();
  const sync = useCallback(() => setOpen(window.location.hash === HASH), []);

  useEffect(() => {
    sync();
    // Ссылка Next на якорь той же страницы меняет адрес без события hashchange — ловим само нажатие.
    const click = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (link?.origin === window.location.origin && link.hash === HASH && link.pathname === window.location.pathname
        && link.search === window.location.search && new URLSearchParams(link.search).toString() === search) setOpen(true);
    };
    window.addEventListener("hashchange", sync);
    document.addEventListener("click", click);
    return () => { window.removeEventListener("hashchange", sync); document.removeEventListener("click", click); };
  }, [sync, stamp, search]);

  const close = useCallback(() => {
    setOpen(false);
    if (window.location.hash === HASH) history.replaceState(null, "", window.location.pathname + window.location.search);
  }, []);

  return <Sheet open={open} onClose={close} title="Записать клиента">
    <QuickForm key={`${open}-${day}-${time}-${suggestedMinutes ?? ""}-${client ?? ""}`} save={save} clients={clients} services={services} day={day} time={time} client={client} busy={busy} today={today} now={now} rules={rules} suggestedMinutes={suggestedMinutes} reliability={reliability} />
  </Sheet>;
}

function QuickForm({ save, clients, services, day: initialDay, time: initialTime, client, busy, today, now, rules, suggestedMinutes, reliability }: {
  save: (state: FormState, data: FormData) => Promise<FormState>; clients: { id: string; name: string }[]; services: BookingService[]; rules: ScheduleRules | null; suggestedMinutes?: number;
  day: string; time: string; client?: string; busy: Busy; today: string; now: string; reliability: Reliability[];
}) {
  const preset = clients.find(item => item.id === client) ?? null;
  const [chosen, setChosen] = useState(preset);
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const [listOpen, setListOpen] = useState(false);
  const [service, setService] = useState("");
  const [duration, setDuration] = useState(suggestedMinutes?.toString() ?? "");
  const serviceMinutes = matchBookingService(services, service)?.minutes ?? 60;
  const parsedMinutes = Number(duration);
  const customMinutes = Number.isInteger(parsedMinutes) && parsedMinutes >= 1 && parsedMinutes <= 1440;
  const newMinutes = rules ? (customMinutes ? parsedMinutes : serviceMinutes) : 60;
  const [day, setDay] = useState(initialDay);
  const [time, setTime] = useState(initialTime);
  const [checked, setChecked] = useState<{ day: string; rows: Busy | null } | undefined>({ day: initialDay, rows: busy });
  const [bookingKey] = useState(browserUuid);
  const listId = useId();

  const rows = checked?.day === day ? checked.rows : undefined;
  const checking = /^\d{4}-\d{2}-\d{2}$/.test(day) && rows === undefined;
  useEffect(() => {
    if (!checking) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void moveTimes(day).then(
        result => { if (active) setChecked({ day, rows: result }); },
        () => { if (active) setChecked({ day, rows: null }); },
      );
    }, 160);
    return () => { active = false; window.clearTimeout(timer); };
  }, [day, checking]);

  const matches = useMemo(() => text.trim().length >= 2 ? clients.filter(item => nameMatches(item.name, text)).slice(0, 6) : [], [clients, text]);
  const exact = !chosen && clients.find(item => item.name.trim().toLowerCase() === text.trim().toLowerCase());
  const showList = listOpen && !chosen && matches.length > 0;

  function choose(item: { id: string; name: string }) { setChosen(item); setText(""); setListOpen(false); }
  function keys(event: KeyboardEvent<HTMLInputElement>) {
    if (!showList) return;
    if (event.key === "ArrowDown") { event.preventDefault(); setActive(i => (i + 1) % matches.length); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setActive(i => (i - 1 + matches.length) % matches.length); }
    else if (event.key === "Enter") { event.preventDefault(); choose(matches[active]); }
    else if (event.key === "Escape") { event.stopPropagation(); setListOpen(false); }
  }

  const clash = rows && /^\d{4}-\d{2}-\d{2}$/.test(day) && /^\d{2}:\d{2}$/.test(time)
    ? bookingConflicts(day, time, newMinutes, rows) : [];
  const past = /^\d{4}-\d{2}-\d{2}$/.test(day) && day < today;
  const record = chosen ? reliability.find(item => item.client_id === chosen.id) : undefined;
  const flag = record ? [record.missed ? `${record.missed} ${plural(record.missed, "неявка", "неявки", "неявок")}` : "",
    record.late ? `${record.late} ${plural(record.late, "поздняя отмена", "поздние отмены", "поздних отмен")}` : ""]
    .filter(Boolean).join(" и ") + ` из ${record.attended + record.missed + record.late} ${plural(record.attended + record.missed + record.late, "записи", "записей", "записей")}` : "";

  return <MutationForm save={save} submit="Записать" variant="primary" icon="check" block feedback="booking" disabled={checking} done={`Записана: ${chosen?.name ?? text.trim()}, ${bookingDate(day) ?? day} · ${time}`}>
    <input type="hidden" name="bookingKey" value={bookingKey} />
    <div className={chosen ? "field ui-field combo is-chosen" : "field ui-field combo"}>
      <label htmlFor={listId + "-input"}>Клиент</label>
      {chosen ? <div className="combo-chosen">
        <span className="avatar avatar-sm" aria-hidden="true">{initials(chosen.name)}</span>
        <span className="combo-chosen-text"><b>{chosen.name}</b><small>Выбран существующий клиент</small></span>
        <button type="button" className="btn btn-sm btn-quiet" onClick={() => setChosen(null)} id={listId + "-input"}>Другой</button>
        <input type="hidden" name="clientId" value={chosen.id} />
      </div> : <>
        <input id={listId + "-input"} className="input" name="name" maxLength={160} autoComplete="off" value={text} required data-autofocus=""
          placeholder="Имя или фамилия, например Севара" role="combobox" aria-expanded={showList} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={showList ? `${listId}-${active}` : undefined}
          onChange={event => { setText(event.target.value); setActive(0); setListOpen(true); }} onKeyDown={keys}
          onFocus={() => setListOpen(true)} onBlur={() => window.setTimeout(() => setListOpen(false), 150)} />
        {showList && <ul className={`combo-list ${styles.suggestions}`} role="listbox" id={listId} aria-label="Похожие клиенты">
          {matches.map((item, index) => <li key={item.id} id={`${listId}-${index}`} role="option" aria-selected={index === active}
            onPointerDown={event => event.preventDefault()} onClick={() => choose(item)}>
            <Icon name="clients" /><span>{item.name}</span><small>выбрать</small>
          </li>)}
        </ul>}
        {exact ? <div className={styles.duplicate}>
          <p className="field-hint field-warn">Клиент «{exact.name}» уже есть.</p>
          <button type="button" className="btn" onClick={() => choose(exact)}>Выбрать его</button>
          <label className="check-row"><input type="checkbox" name="confirmNew" required /><span>Это другой человек — создать нового</span></label>
        </div> : <p className="field-hint">
          {matches.length ? "Выберите из списка или продолжайте ввод — новый клиент создастся вместе с записью."
            : text.trim().length >= 2 ? "Такого клиента нет — новый создастся вместе с записью." : "Начните вводить — покажем похожих клиентов."}
        </p>}
      </>}
      {/* Новая клиентка — сразу с телефоном (A-015, персона P1): иначе «Позвонить» и напоминания не работают. Поле необязательное. */}
      {!chosen && !matches.length && text.trim().length >= 2 && <div className="field ui-field">
        <label htmlFor={listId + "-phone"}>Телефон новой клиентки</label>
        <input id={listId + "-phone"} name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={32}
          placeholder="+998 90 000 00 00" pattern="[+0-9\s\(\)\-]{5,}" />
        <p className="field-hint">Можно оставить пустым и добавить потом в карточке.</p>
      </div>}
      {/* Pro «Надёжность клиентки»: пометка при записи, только если были неявки или поздние отмены (K, 24.11). */}
      {chosen && flag && <p className="field-hint field-warn" data-testid="booking-reliability"><Icon name="info" />{flag}</p>}
    </div>
    <Row>
      <Field label="Дата записи"><DateInput name="day" value={day} caption={bookingDate(day)} onChange={event => {
        const next = event.target.value;
        if (next === day) return;
        setDay(next);
        setChecked(undefined);
      }} required /></Field>
      <Input type="time" label="Время записи" name="time" value={time} onChange={event => setTime(event.target.value)} required />
    </Row>
    <div role="status" className={checking || rows === null ? undefined : "visually-hidden"}>
      {checking && <p className="field-hint">Проверяем занятость…</p>}
      {rows === null && <p className="field-hint field-warn">Не удалось проверить занятость. Время можно указать вручную.</p>}
    </div>
    {rows && <GapChips day={day} rules={rules} busy={rows} minutes={newMinutes} today={today} now={now} value={time} onPick={setTime} />}
    {rules && <ScheduleBookingFields day={day} time={time} rules={rules}
      defaultMinutes={serviceMinutes} initialMinutes={suggestedMinutes} onDuration={setDuration} />}
    {past && <p className="field-hint field-warn" role="status"><Icon name="info" />Это прошлая дата — {longDay(day)}. Запись встанет в прошлое; проверьте год.</p>}
    {clash.length > 0 && <p className="field-hint field-warn" role="status"><Icon name="clock" />
      В это время уже {clash.length === 1 ? "записан клиент" : `записано ${clash.length}`}: {clash.map(item => `${item.name} ${item.time}–${endTime(item.time, item.minutes)}`).join(", ")}. Записать можно и так.</p>}
    <Input label="Услуга" name="service" value={service} onChange={e => setService(e.target.value)} list="services" maxLength={160} autoComplete="off"
      placeholder={services.length ? `Например, ${services[0].name.toLowerCase()}` : "Например, консультация"} />
    {services.length > 0 && <div className="chips" role="group" aria-label="Быстрый выбор услуги">
      {services.slice(0, 3).map(item => <button key={item.name} type="button" className="chip"
        aria-pressed={service === item.name} onClick={() => setService(item.name)}>{item.name}</button>)}
    </div>}
    <datalist id="services">{services.map(item => <option key={item.name} value={item.name} />)}</datalist>
  </MutationForm>;
}
