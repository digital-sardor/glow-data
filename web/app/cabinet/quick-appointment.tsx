"use client";

import { ChoiceLoader } from "../../components/clients/choice-loader";
import { useDraftVault, useLeaveGuard } from "../../components/ui/draft-vault";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Field, Icon, initials, Input, Row } from "../../components/ui";
import { DateInput, Sheet } from "../../components/ui/pickers";
import { MutationForm } from "../../components/ui/mutation-form";
import { bookingConflicts, endTime, type ScheduleRules } from "../../features/schedule/time";
import { DayChoices, useAvailability } from "./booking-availability";
import type { moveTimes } from "./actions";
import { ScheduleBookingFields } from "../../features/schedule/booking-fields";
import { GapChips } from "../../features/schedule/gap-chips";
import { matchBookingService, type BookingService } from "../../features/services/booking-match";
import styles from "./booking-client.module.css";
import { browserUuid } from "../../lib/browser-uuid";
import { choiceLabel, clientNameKey, type ClientChoice } from "../../lib/client-choice";
import { searchKey } from "../../lib/translit";
import { plural } from "../../components/clients/format";
import type { FormState } from "../../lib/practice";

type BookingDraft = {
  chosen: string | null; text: string; phone: string; service: string; duration: string;
  day: string; time: string; bookingKey: string;
};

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
export function QuickAppointment({ sameTime, repeatStep, repeatService, save, clients, services, day, time, client, stamp, busy, today, now = "00:00", rules, suggestedMinutes, reliability = [] }: {
  save: (state: FormState, data: FormData) => Promise<FormState>;
  clients: ClientChoice[] | null; services: BookingService[]; rules: ScheduleRules | null; suggestedMinutes?: number;
  day: string; time: string; client?: string; repeatService?:string; repeatStep?:{id:string;position:number}; sameTime?:boolean;
  /** Меняется после новой записи (день и число записей): лист закрывается сам. */
  stamp: string;
  busy: Busy; today: string; now?: string; reliability?: Reliability[];
}) {
  const [open, setOpen] = useState(false);
  const vault=useDraftVault();
  const draft = useRef<BookingDraft | null>(null);
  const [generation, setGeneration] = useState(0);
  const search = useSearchParams().toString();
  const params=new URLSearchParams(search);
  const router=useRouter();
  const storageKey=["booking",params.get("day"),params.get("client"),params.get("time"),params.get("minutes")].join("/") + (params.has("repeat") ? "/repeat/"+params.get("repeat") : "");
  const [ready,setReady]=useState<string|null>(null);
  useEffect(()=>{
    let current=true;
    draft.current=null;
    if(!vault){setReady(storageKey);return;}
    void vault.read<BookingDraft>(storageKey).then(result=>{
      if(!current)return;
      draft.current=result?.details??null;
      setReady(storageKey);
    }).catch(()=>{if(current)setReady(storageKey)});
    return ()=>{current=false};
  },[storageKey,vault]);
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
    const url=new URL(window.location.href);
    if(url.searchParams.has("repeat")){
      url.searchParams.delete("client");
      url.searchParams.delete("repeat");
      router.replace(url.pathname+url.search,{scroll:false});
    } else if (window.location.hash === HASH) history.replaceState(null, "", window.location.pathname + window.location.search);
  }, [router]);

  async function submit(previous:FormState,fields:FormData){
    try {
      if (params.get("repeat") && client===fields.get("clientId") && repeatService===fields.get("service")) {
        fields.set("repeatCharge",params.get("repeat")!);
        if (repeatStep) fields.set("repeatStep", repeatStep.id);
      }
      return await save(previous,fields);
    } catch(error) {
      const digest=error && typeof error==="object" && "digest" in error ? String(error.digest) : "";
      if(digest.startsWith("NEXT_REDIRECT") && digest.includes("booked=")){
        draft.current=null;
        await vault?.drop(storageKey);
      }
      throw error;
    }
  }
  return <Sheet open={open && ready===storageKey} onClose={close} title="Записать клиента">
    <ChoiceLoader inline={clients} purpose="booking" waitForSelection={!!client || !!draft.current?.chosen}>{(choices,feedback)=><QuickForm stepPosition={repeatStep?.position} sameTime={sameTime} directoryStatus={feedback} initialService={client ? repeatService : undefined} draft={draft} storageKey={storageKey} reset={() => { draft.current = null; void vault?.drop(storageKey); setGeneration(n => n + 1); }}
      key={`${generation}-${open}-${day}-${time}-${suggestedMinutes ?? ""}-${client ?? ""}`} save={submit} clients={choices} services={services} day={day} time={time} client={client} busy={busy} today={today} now={now} rules={rules} suggestedMinutes={suggestedMinutes} reliability={reliability} />}</ChoiceLoader>
  </Sheet>;
}

function QuickForm({ stepPosition, sameTime, directoryStatus, initialService="", draft, storageKey, reset, save, clients, services, day: initialDay, time: initialTime, client, busy, today, now, rules, suggestedMinutes, reliability }: {
  stepPosition?:number; sameTime?:boolean; directoryStatus:React.ReactNode; initialService?:string; draft: { current: BookingDraft | null }; storageKey:string; reset: () => void;
  save: (state: FormState, data: FormData) => Promise<FormState>; clients: ClientChoice[]; services: BookingService[]; rules: ScheduleRules | null; suggestedMinutes?: number;
  day: string; time: string; client?: string; busy: Busy; today: string; now: string; reliability: Reliability[];
}) {
  const vault=useDraftVault();
  const [persistence,setPersistence]=useState<"empty"|"pending"|"saved"|"memory">("empty");
  useLeaveGuard(persistence==="memory"||persistence==="pending");
  const [saved] = useState(() => draft.current);
  const preset = clients.find(item => item.id === client) ?? null;
  const [chosen, setChosen] = useState(saved ? clients.find(c => c.id === saved.chosen) ?? null : preset);
  const [text, setText] = useState(saved?.text ?? "");
  const [active, setActive] = useState(-1);
  const [confirmNew, setConfirmNew] = useState(false);
  const [phone, setPhone] = useState(saved?.phone ?? "");
  const nameInput = useRef<HTMLInputElement>(null);
  const changeButton = useRef<HTMLButtonElement>(null);
  const [listOpen, setListOpen] = useState(false);
  const [service, setService] = useState(saved?.service ?? initialService);
  const [duration, setDuration] = useState(saved?.duration ?? suggestedMinutes?.toString() ?? "");
  const selectedService = matchBookingService(services, service);
  const serviceMinutes = selectedService?.minutes ?? 60;
  const parsedMinutes = Number(duration);
  const customMinutes = Number.isInteger(parsedMinutes) && parsedMinutes >= 1 && parsedMinutes <= 1440;
  const newMinutes = rules ? (customMinutes ? parsedMinutes : serviceMinutes) : 60;
  const [day, setDay] = useState(saved?.day ?? initialDay);
  const [time, setTime] = useState(saved?.time ?? initialTime);
  const [bookingKey] = useState(() => saved?.bookingKey ?? browserUuid());
  useEffect(() => {
    const dirty = text || phone || service !== initialService || chosen !== preset || day !== initialDay || time !== initialTime
      || duration !== (suggestedMinutes?.toString() ?? "");
    draft.current = dirty ? { chosen: chosen?.id ?? null, text, phone, service, duration, day, time, bookingKey } : null;
    let current=true;
    if(!draft.current){
      setPersistence("empty");
      void vault?.drop(storageKey);
    }else if(!vault)setPersistence("memory");
    else{
      setPersistence("pending");
      void vault.put(storageKey,draft.current).then(()=>{if(current)setPersistence("saved")})
        .catch(()=>{if(current)setPersistence("memory")});
    }
    return ()=>{current=false};
  }, [draft, text, phone, service, initialService, chosen, preset, day, time, duration, bookingKey, initialDay, initialTime, suggestedMinutes,vault,storageKey]);
  const listId = useId();

  const { rows, checking, refresh } = useAvailability(day, initialDay, busy);
  function changeDay(next: string) {
    if (day === next) return;
    setDay(next);
    refresh();
  }
  const options = useMemo(() => {
    const q = service.trim().toLowerCase();
    if (!q) return services.slice(0, 3);
    if (selectedService?.name.toLowerCase()===q) return [];
    const key = searchKey(q);
    const result: BookingService[] = [];
    for (const item of services) {
      if (item.name.toLowerCase().includes(q) || (key && searchKey(item.name).includes(key))) result.push(item);
      if (result.length === 3) break;
    }
    return result;
  }, [service, services, selectedService]);

  const query = clientNameKey(text);
  const index = useMemo(() => clients.map(item => ({
    item, name: clientNameKey(item.name), latin: searchKey(item.name),
  })), [clients]);
  const { matches, exact } = useMemo(() => {
    const exact: ClientChoice[] = [];
    const similar: ClientChoice[] = [];
    const key = searchKey(query);
    if (query) for (const { item, name, latin } of index) {
      if (name === query) exact.push(item);
      else if (query.length >= 2 && similar.length < 6 && (name.includes(query) || (key && latin.includes(key)))) similar.push(item);
    }
    return { exact, matches: exact.concat(similar.slice(0, Math.max(0, 6 - exact.length))) };
  }, [index, query]);
  const showList = listOpen && !chosen && !confirmNew && matches.length > 0;
  const highlighted = active >= 0 && active < matches.length ? active : -1;

  function choose(item: ClientChoice) {
    setChosen(item); setText(""); setPhone(""); setConfirmNew(false); setListOpen(false);
    requestAnimationFrame(() => changeButton.current?.focus({ preventScroll: true }));
  }
  function keys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || !matches.length || confirmNew) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const down = event.key === "ArrowDown";
      const next = !showList || highlighted < 0 ? (down ? 0 : matches.length - 1)
        : (highlighted + (down ? 1 : -1) + matches.length) % matches.length;
      setListOpen(true); setActive(next);
      requestAnimationFrame(() => document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: "nearest" }));
    } else if (showList && event.key === "Enter") {
      event.preventDefault();
      if (highlighted >= 0) choose(matches[highlighted]);
      else if (matches.length === 1) choose(matches[0]);
    } else if (showList && event.key === "Escape") {
      event.preventDefault(); event.stopPropagation(); setActive(-1); setListOpen(false);
    }
  }

  const clash = rows && /^\d{4}-\d{2}-\d{2}$/.test(day) && /^\d{2}:\d{2}$/.test(time)
    ? bookingConflicts(day, time, newMinutes, rows) : [];
  const past = /^\d{4}-\d{2}-\d{2}$/.test(day) && day < today;
  const record = chosen ? reliability.find(item => item.client_id === chosen.id) : undefined;
  const flag = record ? [record.missed ? `${record.missed} ${plural(record.missed, "неявка", "неявки", "неявок")}` : "",
    record.late ? `${record.late} ${plural(record.late, "поздняя отмена", "поздние отмены", "поздних отмен")}` : ""]
    .filter(Boolean).join(" и ") + ` из ${record.attended + record.missed + record.late} ${plural(record.attended + record.missed + record.late, "записи", "записей", "записей")}` : "";

  const resume = saved && <div className="booking-resumed">
        <span role="status">Черновик восстановлен</span>
        <button type="button" className="btn btn-sm btn-quiet" onClick={reset}>Начать заново</button>
      </div>;
  return <MutationForm before={resume && <div className="resume-foot">{resume}</div>} save={save} submit="Записать" variant="primary" icon="check" block sheetActions feedback="booking" disabled={checking || !!directoryStatus} done={`Записана: ${chosen ? choiceLabel(chosen) : text.trim()}, ${bookingDate(day) ?? day} · ${time}`}>
    {initialService && (!saved || stepPosition) && chosen?.id===preset?.id && service===initialService &&
      <div className="repeat-preset"><Icon name="refresh" />{stepPosition ? `Шаг ${stepPosition} плана. Проверьте дату и время.` : sameTime && time===initialTime && day===initialDay ? "Услуга и время как в прошлый раз. Проверьте дату." : "Услуга из прошлого визита. Проверьте дату и время."}</div>}
    {persistence==="memory" && <p className="field-hint field-warn" role="status">Черновик только в памяти. Не обновляйте страницу.</p>}
    <input type="hidden" name="bookingKey" value={bookingKey} />
    <div className="booking-group" data-draft-state={persistence}>
      {resume && <div className="resume-top">{resume}</div>}
      <div className={chosen ? "field ui-field combo is-chosen" : "field ui-field combo"}>
        <div className={styles.clientLabel}>
          <label htmlFor={chosen ? undefined : listId + "-input"}>Клиент</label>
          {!saved && <span className={styles.draftStatus}>{persistence==="saved"?"Черновик сохранён":persistence==="pending"?"Сохраняем…":""}</span>}
        </div>
        {chosen ? <div className="combo-chosen">
          <span className="avatar avatar-sm" aria-hidden="true">{initials(chosen.name)}</span>
          <span className="combo-chosen-text"><b>{chosen.name}</b><small>{chosen.detail ?? "Выбран существующий клиент"}</small></span>
          <button type="button" className="btn btn-sm btn-quiet" ref={changeButton} onClick={() => {
            if (initialService && service===initialService) setService("");
            setChosen(null); setActive(-1);
            requestAnimationFrame(() => nameInput.current?.focus());
          }}>Другой</button>
          <input type="hidden" name="clientId" value={chosen.id} />
        </div> : <>
          <input ref={nameInput} id={listId + "-input"} className="input" name="name" maxLength={160} autoComplete="off" value={text} required data-autofocus=""
            placeholder="Имя или фамилия" role="combobox" aria-expanded={showList} aria-controls={showList ? listId : undefined} aria-autocomplete="list"
            aria-activedescendant={showList && highlighted >= 0 ? `${listId}-${highlighted}` : undefined}
            onChange={event => { setText(event.target.value); setActive(-1); setConfirmNew(false); setListOpen(true); }} onKeyDown={keys}
            onFocus={() => setListOpen(true)} onBlur={() => setActive(-1)} />
          {/* Список в потоке. Если убрать его при потере фокуса, цель нажатия сдвинется
              между pointerdown и click. Выбор, отметка о новой карточке и Escape закрывают список. */}
          {showList && <ul className={`combo-list ${styles.suggestions}`} role="listbox" id={listId} aria-label="Похожие клиенты">
            {matches.map((item, index) => <li key={item.id} id={`${listId}-${index}`} role="option" aria-selected={index === highlighted}
              onPointerDown={event => event.preventDefault()} onClick={() => choose(item)}>
              <Icon name="clients" /><span>{item.name}</span>{item.detail && <small>{item.detail}</small>}<Icon name="chevron-right" />
            </li>)}
          </ul>}
          {directoryStatus ?? (exact.length > 0 ? <div className={styles.duplicate}>
            {!confirmNew && (showList
              ? <p className="field-hint" role="status">{exact.length > 1 ? "Совпадают имена. Выберите нужную карточку." : "Такой клиент уже есть в списке."}</p>
              : <button type="button" className="btn btn-sm" onClick={() => nameInput.current?.focus()}>Показать совпадения</button>)}
            <label className="check-row"><input type="checkbox" name="confirmNew" required checked={confirmNew}
              onChange={event => setConfirmNew(event.target.checked)} /><span>Создать новую карточку с этим именем</span></label>
          </div> : <p className="field-hint">
            {matches.length ? "Выберите клиента из списка или введите имя нового."
              : query.length >= 2 ? "Новая карточка появится вместе с записью." : "Найдите клиента или создайте нового."}
          </p>)}
        </>}
        {!directoryStatus && !chosen && (query.length > 0 || phone || confirmNew) && (!exact.length || confirmNew || phone) && <div className="field ui-field">
          <label htmlFor={listId + "-phone"}>Телефон новой клиентки</label>
          <input id={listId + "-phone"} name="phone" type="tel" inputMode="tel" autoComplete="off" maxLength={32} value={phone}
            onChange={event => setPhone(event.target.value)} title="Введите от 5 до 15 цифр."
            placeholder="+998 90 000 00 00" pattern="(?:[+\s\(\)\-]*[0-9]){5,15}[+\s\(\)\-]*" />
          <p className="field-hint">Можно добавить позже.</p>
        </div>}
        {/* Pro «Надёжность клиентки»: пометка при записи, только если были неявки или поздние отмены (K, 24.11). */}
        {chosen && flag && <p className="field-hint field-warn" data-testid="booking-reliability"><Icon name="info" />{flag}</p>}
      </div>
      <Row>
        <Field label="Дата записи"><DateInput name="day" value={day} caption={bookingDate(day)} onChange={event => changeDay(event.target.value)} required /></Field>
        <Input type="time" label="Время записи" name="time" value={time} onChange={event => setTime(event.target.value)} required />
      </Row>
      <DayChoices today={today} value={day} onPick={changeDay} />
      <div role="status" className={checking || rows === null ? undefined : "visually-hidden"}>
        {checking && <p className="field-hint">Проверяем занятость…</p>}
        {rows === null && <p className="field-hint field-warn">Не удалось проверить занятость. Время можно указать вручную. <button type="button" className="link-btn" onClick={refresh}>Проверить ещё раз</button></p>}
      </div>
      {rows && <GapChips day={day} rules={rules} busy={rows} minutes={newMinutes} today={today} now={now} value={time} onPick={setTime} />}
    </div>
    <div className="booking-group">
      {rules && <ScheduleBookingFields day={day} time={time} rules={rules}
        defaultMinutes={serviceMinutes} initialMinutes={saved?.duration ? Number(saved.duration) : suggestedMinutes} onDuration={setDuration} />}
      {past && <p className="field-hint field-warn" role="status"><Icon name="info" />Это прошлая дата — {longDay(day)}. Проверьте год.</p>}
      {clash.length > 0 && <p className="field-hint field-warn" role="status"><Icon name="clock" />
        В это время уже {clash.length === 1 ? "записан клиент" : `записано ${clash.length}`}: {clash.map(item => `${item.name} ${item.time}–${endTime(item.time, item.minutes)}`).join(", ")}. Записать можно и так.</p>}
      <Input label="Услуга" name="service" value={service} onChange={e => setService(e.target.value)} list="services" maxLength={160} autoComplete="off"
        placeholder={services.length ? `Например, ${services[0].name.toLowerCase()}` : "Например, консультация"}
        hint={service.trim() && !selectedService?.priced ? "Услуги нет в прайсе. Укажите цену при закрытии приёма." : undefined} />
      {options.length > 0 && <div className="chips" role="group" aria-label="Быстрый выбор услуги">
        {options.map(item => <button key={item.name} type="button" className="chip"
          aria-pressed={service.trim() === item.name} onClick={() => setService(item.name)}>{item.name}</button>)}
      </div>}
      <datalist id="services">{services.map(item => <option key={item.name} value={item.name} />)}</datalist>
    </div>
  </MutationForm>;
}
