"use client";

import Link from "next/link";
import { useDeferredValue, useState } from "react";
import { Avatar, Empty, Icon, Tag } from ".";

export type ClientRow = { id: string; name: string; phone: string; last: string | null; visits: number; balance: string };

const date = (value: string) => new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(value + "T00:00:00Z"));

export function ClientList({ clients }: { clients: ClientRow[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "debt" | "advance">("all");
  const deferred = useDeferredValue(query.trim().toLowerCase());
  const digits = deferred.replace(/\D/g, "");
  const shown = clients.filter(client => {
    const balance = Number(client.balance);
    if (filter === "debt" && balance >= 0) return false;
    if (filter === "advance" && balance <= 0) return false;
    if (!deferred) return true;
    return client.name.toLowerCase().includes(deferred) || (digits.length > 2 && client.phone.replace(/\D/g, "").includes(digits));
  });
  const debts = clients.filter(client => Number(client.balance) < 0).length;
  const advances = clients.filter(client => Number(client.balance) > 0).length;
  return <div className="stack">
    <div className="search">
      <Icon name="search" />
      <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Имя или телефон"
        aria-label="Поиск клиента" autoComplete="off" enterKeyHint="search" />
    </div>
    <div className="chips" role="group" aria-label="Отбор">
      <button type="button" className="chip" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>Все <span className="count">{clients.length}</span></button>
      <button type="button" className="chip" aria-pressed={filter === "debt"} onClick={() => setFilter("debt")}>С долгом <span className="count">{debts}</span></button>
      <button type="button" className="chip" aria-pressed={filter === "advance"} onClick={() => setFilter("advance")}>С авансом <span className="count">{advances}</span></button>
    </div>
    {shown.length ? <ul className="list">{shown.map(client => {
      const balance = Number(client.balance);
      return <li key={client.id}>
        <Link className="lrow" href={`/cabinet/clients/${client.id}`} aria-label={client.name}>
          <Avatar name={client.name} />
          <span className="lrow-main">
            <span className="lrow-title">{client.name}</span>
            <span className="lrow-sub">{[client.phone, client.last ? `последний визит ${date(client.last)}` : "визитов ещё не было"].filter(Boolean).join(" · ")}</span>
          </span>
          <span className="lrow-end">
            {balance < 0 ? <Tag tone="bad">Долг {(-balance).toLocaleString("ru-RU")}</Tag> : balance > 0 ? <Tag tone="accent">Аванс {balance.toLocaleString("ru-RU")}</Tag> : null}
            <Icon name="chevron-right" className="lrow-chev" />
          </span>
        </Link>
      </li>;
    })}</ul> : <Empty icon="search" title="Никого не нашли.">Проверьте написание или сбросьте отбор.</Empty>}
  </div>;
}
