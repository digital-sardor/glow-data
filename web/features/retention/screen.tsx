import { ActionLink, Disclosure, Field, Money, PageHeader, Section, Stack } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { dateText } from "../../lib/dates";
import { can } from "../../lib/features";
import { roundedMoney } from "../../lib/money-format";
import { plural } from "../../components/clients/format";
import { Tabs, type TabSpec } from "../../components/ui/tabs";
import { Fragment } from "react";
import { inCabinet } from "../../lib/session";
import { saveTemplate } from "./actions";
import { dueList, readContact, readDue, readTemplates, retentionPreview } from "./data";
import { careKeys, channelNames, labels, reasons, type Language, type MessageKey, type Templates } from "./messages";
import { ContactPreference, Queue } from "./queue-ui";
import { contactCount, summarizeQueue } from "./queue";
import { messageWindows, touchJournal } from "./care";
import { uzbekReview } from "./uzbek";
import { Campaigns, RetentionCare, RetentionResults, RetentionSources, OutcomeForm } from "./growth";

export { retentionPreview };

/** «4,7 млн сум», «950 тыс сум» — для строки-сводки. */
function about(value: number) {
  const { number, unit } = roundedMoney(value);
  return unit === "сум" ? `${number}\u00a0сум` : `${number}\u00a0${unit}\u00a0сум`;
}

export async function loadRetentionPage(initialReason?: "long") {
  const data = await inCabinet(async sql => {
    const rows = await readDue(sql);
    return { rows, templates: await readTemplates(sql), windows: await messageWindows(sql, rows.map(row => row.serviceName)) };
  });
  if (!data) return null;
  const summary = summarizeQueue(data.rows);
  const count = contactCount(data.rows);
  // Сводка одной строкой; дальше вкладки: первая отвечает «кому написать сегодня», забота и источники — касанием.
  const parts = [`${count} ${plural(count, "клиентка", "клиентки", "клиенток")}`];
  if (summary.priced > 0) parts.push(`по прайсу около ${about(summary.total)}`);
  if (summary.debt > 0) parts.push(`долг ${about(summary.debt)}`);
  const tabs: TabSpec[] = [{ id: "queue", label: "Кому написать", count: count }];
  const panels = [<Queue initialReason={initialReason} key={initialReason ?? "queue"} {...data} />];
  const [followup, campaigns, referrals] = await Promise.all([can("followup"), can("campaigns"), can("referrals")]);
  if (followup || campaigns) {
    tabs.push({ id: "care", label: "Забота", anchors: ["retention-care", "retention-campaigns"] });
    panels.push(<Stack key="care">
      {followup && await Promise.all([RetentionCare(), RetentionResults()]).then(([care, results]) => <>{care}{results}</>)}
      {campaigns && await Campaigns()}
    </Stack>);
  }
  if (referrals) {
    tabs.push({ id: "sources", label: "Клиенты", anchors: ["retention-sources", "retention-gold"] });
    panels.push(<Fragment key="sources">{await RetentionSources()}</Fragment>);
  }
  return <div className="page">
    <PageHeader title="Вернуть" back="/cabinet" backLabel="Сегодня" subtitle={parts.join(" · ")} />
    {tabs.length > 1 ? <Tabs deferInactive tabs={tabs} label="Вернуть">{panels}</Tabs> : panels[0]}
  </div>;
}

/** Базовая: сколько поводов есть в кабинете — без имён, только числа (страница закрытого раздела). */
export async function RetentionTeaser() {
  const rows = await dueList();
  const items = reasons.map(kind => ({ kind, count: new Set(rows.filter(row => row.kind === kind).map(row => row.clientId)).size }))
    .filter(item => item.count > 0);
  if (!items.length) return <p className="muted small">Пока некому напомнить.</p>;
  // Сумма по поводам больше числа клиенток: у одной бывает два повода (круг 8 — «27 не сходится с 16»). Итог — честно, без повторов.
  const total = new Set(rows.map(row => row.clientId)).size;
  return <>
    <ul className="list">{items.map(({ kind, count }) => <li key={kind} className="lrow">
      <span className="lrow-main"><span className="lrow-title">{labels[kind]}</span></span>
      <span className="lrow-end num">{count} {plural(count, "клиентка", "клиентки", "клиенток")}</span>
    </li>)}</ul>
    {items.length > 1 && <p className="muted small">Всего {total} {plural(total, "клиентка", "клиентки", "клиенток")}: у одной может быть несколько поводов.</p>}
  </>;
}

export async function RetentionToday({ date }: { date: string }) {
  // При открытом «Плане дня» поводы вернуть клиенток уже стоят в плане — отдельный блок повторял бы их (круг 6).
  if (await can("dayplan")) return null;
  const rows = await dueList(date);
  const summary = summarizeQueue(rows);
  const count = contactCount(rows);
  // На «Сегодня» — одна строка-сводка со ссылкой: сам список живёт на «Вернуть», а «Кому написать» уже есть выше (круг 4).
  const parts = [];
  if (summary.priced > 0) parts.push(`по прайсу около ${about(summary.total)}`);
  if (summary.debt > 0) parts.push(`долг ${about(summary.debt)}`);
  return <Section title="Вернуть" icon="send" count={count}
    action={<ActionLink href="/cabinet/retention" variant="ghost" size="sm">Открыть список</ActionLink>}>
    <p className="muted small">{rows.length ? (parts.length ? parts.join(" · ") : `${count} ${plural(count, "клиентка", "клиентки", "клиенток")}`) : "Пока некому напомнить."}</p>
  </Section>;
}

export async function RetentionClient({ clientId }: { clientId: string }) {
  const contact = await inCabinet(async sql => {
    const result = await readContact(sql, clientId);
    const outcomes = result && await can("followup", sql) ? await touchJournal(sql, clientId) : [];
    return result && { ...result, outcomes };
  });
  if (!contact) return null;
  if (!contact.log.length && !contact.muted && !contact.snoozedUntil) {
    return <Disclosure id="retention-contact" summary="Настройки напоминаний" icon="bell" quiet>
      <ContactPreference clientId={clientId} choice="mute" />
    </Disclosure>;
  }
  return <Section title="Журнал касаний" icon="send" id="retention-contact">
    <Stack>
      {!contact.log.length ? <p>Отправленные сообщения ещё не отмечены.</p> :
        <Stack small>{contact.log.map(item => {
          const outcome = contact.outcomes.find(row => row.id === item.id);
          return <div key={item.id} className="lrow contact-outcome">
            <div><strong>{labels[item.key]}</strong><p>{channelNames[item.channel as keyof typeof channelNames]} · {dateText(item.date)} · {item.time}</p></div>
            {outcome && <OutcomeForm item={outcome} />}
          </div>;
        })}</Stack>}
      {contact.muted ? <p>Не беспокоить</p> :
        contact.snoozedUntil && <p>Отложено до {dateText(contact.snoozedUntil)}</p>}
      <ContactPreference clientId={clientId} choice={contact.muted || contact.snoozedUntil ? "resume" : "mute"} />
    </Stack>
  </Section>;
}

function TemplateEditors({ keys, templates, language }: { keys: MessageKey[]; templates: Templates; language: Language }) {
  return <Stack>{keys.map(key => <Disclosure key={key} summary={labels[key]} quiet>
    <MutationForm save={saveTemplate} submit="Сохранить шаблон" done="Шаблон сохранён">
      <input type="hidden" name="key" value={key} />
      <input type="hidden" name="language" value={language} />
      <Field label="Текст шаблона">
        <textarea name="body" defaultValue={templates[key][language]} rows={3} required maxLength={1000} lang={language} />
      </Field>
    </MutationForm>
  </Disclosure>)}</Stack>;
}

export async function RetentionTemplates() {
  const data = await inCabinet(async sql => {
    const keys: MessageKey[] = [...reasons];
    if (await can("followup", sql)) keys.push(...careKeys);
    if (await can("campaigns", sql)) keys.push("campaign");
    return { templates: await readTemplates(sql), keys };
  });
  if (!data) return null;
  return <Section title="Шаблоны сообщений" id="templates" icon="send"
    description="В черновик можно подставить {имя}, {сумма} и {окна}.">
    <Stack>
      <TemplateEditors {...data} language="ru" />
      <Disclosure summary="Шаблоны на узбекском" quiet>
        <Stack>
          <p>{uzbekReview}</p>
          <TemplateEditors {...data} language="uz" />
        </Stack>
      </Disclosure>
    </Stack>
  </Section>;
}
