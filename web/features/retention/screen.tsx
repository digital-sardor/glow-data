import { ActionLink, Disclosure, Field, Money, PageHeader, Section, Stack } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { dateText } from "../../lib/dates";
import { can } from "../../lib/features";
import { FeatureGate } from "../tier/gate";
import { inCabinet } from "../../lib/session";
import { saveTemplate } from "./actions";
import { dueList, readContact, readDue, readTemplates, retentionPreview } from "./data";
import { careKeys, channelNames, labels, reasons, type Language, type MessageKey, type Templates } from "./messages";
import { ContactPreference, Queue } from "./queue-ui";
import { summarizeQueue } from "./queue";
import { messageWindows, touchJournal } from "./care";
import { uzbekReview } from "./uzbek";
import { Campaigns, RetentionCare, RetentionResults, RetentionSources, OutcomeForm } from "./growth";

export { retentionPreview };

export async function RetentionPage() {
  const data = await inCabinet(async sql => {
    const rows = await readDue(sql);
    return { rows, templates: await readTemplates(sql), windows: await messageWindows(sql, rows.map(row => row.serviceName)) };
  });
  if (!data) return null;
  const summary = summarizeQueue(data.rows);
  return <div className="page">
    <PageHeader title="Вернуть" back="/cabinet" backLabel="Сегодня"
      subtitle={`Клиенток для возврата: ${summary.count}`} />
    <Stack>
      {summary.priced > 0 && <p>Потенциал возврата <Money value={summary.total} /> · с известной ценой у {summary.priced} из {summary.count}</p>}
      {summary.debt > 0 && <p>Долг к напоминанию <Money value={summary.debt} /></p>}
      <Queue {...data} />
      <FeatureGate feature="followup"><RetentionCare /><RetentionResults /></FeatureGate>
      <FeatureGate feature="campaigns"><Campaigns /></FeatureGate>
      <FeatureGate feature="referrals"><RetentionSources /></FeatureGate>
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
          return <div key={item.id} className="lrow">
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
