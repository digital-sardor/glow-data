"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Field, Icon, Input, Select, Sheet } from "../../../components/ui";
import { russianValidity } from "../../../components/ui/validity";

/* Период одной строкой сегментов; свои даты и клиент — в листе снизу (на ноутбуке — окно), чтобы первый экран оставался лёгким. */
export function PeriodFilter({ presets, from, to, clients, client, custom }: {
  presets: { label: string; href: string; current: boolean }[];
  from: string; to: string; clients: { id: string; name: string }[]; client: string | null;
  /** Подпись выбранного своего периода или клиента — видна на кнопке. */
  custom: string | null;
}) {
  const [open, setOpen] = useState(false);
  return <div className="period-bar">
    <nav className="seg period-seg" aria-label="Быстрый выбор периода">
      {presets.map(preset => <Link key={preset.label} href={preset.href} aria-current={preset.current ? "true" : undefined}>{preset.label}</Link>)}
    </nav>
    <button type="button" className={custom ? "chip period-more is-set" : "chip period-more"} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
      <Icon name="filter" /><span className={custom ? "visually-hidden" : "period-more-label"}>Свои даты</span>{custom && <span className="period-more-value">{custom}</span>}
    </button>
    <Sheet open={open} onClose={() => setOpen(false)} title="Период и клиент">
      <form action="/cabinet/finances" method="get" className="stack" {...russianValidity}>
        <div className="row-2">
          <Input label="Период с" type="date" name="from" defaultValue={from} required />
          <Input label="Период по" type="date" name="to" defaultValue={to} required />
        </div>
        {clients.length > 0 && <Field label="По клиенту"><Select name="client" defaultValue={client ?? ""}>
          <option value="">Весь кабинет</option>
          {clients.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </Select></Field>}
        <Button variant="primary" icon="filter" block>Показать финансы</Button>
      </form>
    </Sheet>
  </div>;
}
