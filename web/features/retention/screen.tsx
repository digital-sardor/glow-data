import { ActionLink, Disclosure, Field, Money, PageHeader, Section, Stack } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { dateText } from "../../lib/dates";
import { inCabinet } from "../../lib/session";
import { saveTemplate } from "./actions";
import { dueList, readContact, readDue, readTemplates, retentionPreview } from "./data";
import { channelNames, labels, reasons } from "./messages";
import { ContactPreference, Queue } from "./queue-ui";
import { summarizeQueue } from "./queue";

export { retentionPreview };

export async function RetentionPage() {
  const data = await inCabinet(async sql => ({ rows: await readDue(sql), templates: await readTemplates(sql) }));
  if (!data) return null;
  const summary = summarizeQueue(data.rows);
  return <div className="page">
    <PageHeader title="Вернуть" back="/cabinet" backLabel="Сегодня"
      subtitle={`Клиенток для возврата: ${summary.count}`} />
    <Stack>
      {summary.priced > 0 && <p>Потенциал возврата <Money value={summary.total} /> · с известной ценой у {summary.priced} из {summary.count}</p>}
      {summary.debt > 0 && <p>Долг к напоминанию <Money value={summary.debt} /></p>}
      <Queue {...data} />
    </Stack>
  </div>;
}

export async function RetentionToday({ date }: { date: string }) {
  const rows = await dueList(date);
  const summary = summarizeQueue(rows);
  return <Section title="Вернуть" icon="send" count={new Set(rows.map(row => row.clientId)).size}
    action={<ActionLink href="/cabinet/retention" variant="ghost" size="sm" icon="arrow-right">Открыть список</ActionLink>}>
    {rows.length ? <Stack small>
      {summary.priced > 0 && <p>Потенциал возврата <Money value={summary.total} /></p>}
      {summary.debt > 0 && <p>Долг к напоминанию <Money value={summary.debt} /></p>}
      {rows[0] && <p>{labels[rows[0].kind]} · {rows[0].name}</p>}
    </Stack> : <p>Пока некому напомнить.</p>}
  </Section>;
}

export async function RetentionClient({ clientId }: { clientId: string }) {
  const contact = await inCabinet(sql => readContact(sql, clientId));
  if (!contact) return null;
  return <Section title="Журнал касаний" icon="send" id="retention-contact">
    <Stack>
      {!contact.log.length ? <p>Отправленные сообщения ещё не отмечены.</p> :
        <div className="list">{contact.log.map(item => <div className="lrow" key={item.id}>
          <div><strong>{labels[item.key]}</strong><p>{channelNames[item.channel as keyof typeof channelNames]} · {dateText(item.date)} · {item.time}</p></div>
        </div>)}</div>}
      {contact.muted ? <p>Не беспокоить</p> :
        contact.snoozedUntil && <p>Отложено до {dateText(contact.snoozedUntil)}</p>}
      <ContactPreference clientId={clientId} choice={contact.muted || contact.snoozedUntil ? "resume" : "mute"} />
    </Stack>
  </Section>;
}

export async function RetentionTemplates() {
  const templates = await inCabinet(readTemplates);
  if (!templates) return null;
  return <Section title="Шаблоны сообщений" id="templates" icon="send"
    description="В черновик можно подставить {имя}, {сумма} и {окна}.">
    <Stack>{reasons.map(key => <Disclosure key={key} summary={labels[key]} quiet>
      <MutationForm save={saveTemplate} submit="Сохранить шаблон" done="Шаблон сохранён">
        <input type="hidden" name="key" value={key} />
        <Field label="Текст шаблона">
          <textarea name="body" defaultValue={templates[key]} rows={3} required maxLength={1000} />
        </Field>
      </MutationForm>
    </Disclosure>)}</Stack>
  </Section>;
}
