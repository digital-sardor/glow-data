"use client";

import Link from "next/link";
import { nameMatches } from "../../lib/translit";
import { useDeferredValue, useState } from "react";
import { Avatar, Empty, Icon, Tag } from ".";

export type ClientRow = { id: string; name: string; phone: string; last: string | null; visits: number; balance: string };

const visitsText = (count: number) => `${count} ${count % 10 === 1 && count % 100 !== 11 ? "визит"
  : [2, 3, 4].includes(count % 10) && ![12, 13, 14].includes(count % 100) ? "визита" : "визитов"}`;
const short = (value: number) => value >= 1_000_000
  ? `${(value / 1_000_000).toLocaleString("ru-RU", { maximumFractionDigits: 1 })} млн`
  : value >= 1_000 ? `${Math.round(value / 1_000).toLocaleString("ru-RU")} тыс` : `${value.toLocaleString("ru-RU")} сум`;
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
    return nameMatches(client.name, deferred) || (digits.length > 2 && client.phone.replace(/\D/g, "").includes(digits));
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
    {shown.length ? <ul className="list client-rows">{shown.map(client => {
      const balance = Number(client.balance);
      return <li key={client.id}>
        <Link className="lrow" href={`/cabinet/clients/${client.id}`} aria-label={client.name}>
          <Avatar name={client.name} />
          <span className="lrow-main">
            <span className="lrow-title">{client.name}</span>
            {/* Вторая строка: последний визит, число визитов и плашка долга или аванса — имя занимает всю ширину.
                Телефон ищется, но в строке не нужен; сумма коротко («Долг 300 тыс»), точно — в карточке. */}
            <span className="lrow-meta">
              <span className="lrow-sub">{client.last ? `${date(client.last)} · ${visitsText(client.visits)}` : "Новый клиент · визитов ещё не было"}</span>
              {balance < 0 ? <Tag tone="bad">Долг {short(-balance)}</Tag> : balance > 0 ? <Tag tone="accent">Аванс {short(balance)}</Tag> : null}
            </span>
          </span>
          <span className="lrow-end">
            <Icon name="chevron-right" className="lrow-chev" />
          </span>
        </Link>
      </li>;
    })}</ul> : <Empty icon="search" title="Никого не нашли.">Проверьте написание или сбросьте отбор.</Empty>}
  </div>;
}
