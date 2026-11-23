"use client";

import { useCallback, useEffect, useState } from "react";
import { Field, Input, Row, Select } from "../../components/ui";
import { Sheet } from "../../components/ui/pickers";
import { MutationForm } from "../../components/ui/mutation-form";
import type { FormState } from "../../lib/practice";

const HASH = "#quick-appointment";

/* Быстрая запись — одна точка входа: кнопка «Записать клиента» (в шапке на ноутбуке, внизу на телефоне)
   ведёт на #quick-appointment, и форма открывается листом снизу (на ноутбуке — окном по центру).
   Ссылка «Записать» из карточки клиента приходит с ?client=… — клиент уже выбран. */
export function QuickAppointment({ save, clients, services, day, time, client, stamp }: {
  save: (state: FormState, data: FormData) => Promise<FormState>;
  clients: { id: string; name: string }[]; services: string[];
  day: string; time: string; client?: string;
  /** Меняется после новой записи (день и число записей): лист закрывается сам. */
  stamp: string;
}) {
  const [open, setOpen] = useState(false);
  const sync = useCallback(() => setOpen(window.location.hash === HASH), []);

  useEffect(() => {
    sync();
    // Ссылка Next на якорь той же страницы меняет адрес без события hashchange — ловим само нажатие.
    const click = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (link && link.hash === HASH && link.pathname === window.location.pathname) setOpen(true);
    };
    window.addEventListener("hashchange", sync);
    document.addEventListener("click", click);
    return () => { window.removeEventListener("hashchange", sync); document.removeEventListener("click", click); };
  }, [sync, stamp]);

  const close = useCallback(() => {
    setOpen(false);
    if (window.location.hash === HASH) history.replaceState(null, "", window.location.pathname + window.location.search);
  }, []);

  return <Sheet open={open} onClose={close} title="Записать клиента">
    <MutationForm save={save} submit="Записать" variant="primary" icon="check" block>
      <Input label="Имя нового клиента" name="name" maxLength={160} autoComplete="off" placeholder="Например, Севара Рахимова"
        hint="Новый клиент создаётся сразу вместе с записью." />
      {clients.length > 0 && <Field label="Существующий клиент"><Select name="clientId" defaultValue={client ?? ""}>
        <option value="">Выберите клиента</option>
        {clients.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </Select></Field>}
      <Row>
        <Input type="date" label="Дата записи" name="day" defaultValue={day} required />
        <Input type="time" label="Время записи" name="time" defaultValue={time} required />
      </Row>
      <Input label="Услуга" name="service" list="services" maxLength={160} autoComplete="off" />
      <datalist id="services">{services.map(name => <option key={name} value={name} />)}</datalist>
    </MutationForm>
  </Sheet>;
}
