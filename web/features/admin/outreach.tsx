import { ActionLink, Disclosure, Empty, Section } from "../../components/ui";
import { EventFeed, Template } from "../../components/ui/insight";
import { AdminForm } from "./form";
import { Hidden, Pick, TextBox } from "./parts";
import { contactMedia, day, type Touch } from "./model";
import { contactLinks, templates, type TemplateKey } from "./health";
import { CopyText } from "./copy-text";

export function Outreach({ name, contact, suggested = "welcome", service, ownerContact }: {
  name: string; contact: string; suggested?: TemplateKey; service: string; ownerContact: string;
}) {
  const greeting = "Здравствуйте" + (name ? ", " + name : "") + "! ";
  const bodies: Record<TemplateKey, string> = {
    welcome: "Добро пожаловать в " + service + ". Могу помочь сделать первую запись и показать, как закрыть приём.",
    day3: "Как идут первые дни в " + service + "? Если ещё не добавили первую клиентку, могу показать за пару минут.",
    day7: "Как прошла первая неделя в " + service + "? Удалось записать и закрыть первый приём?",
    trial: "Скоро заканчивается пробный период в " + service + ". Подскажите, удобно ли обсудить продление?",
    payment: "Напоминаю об оплате подписки " + service + ". Напишите, если нужны реквизиты или счёт.",
    silent: "Давно не общались по " + service + ". Что сейчас мешает пользоваться кабинетом? Могу помочь с настройкой.",
  };
  function card(key: TemplateKey) {
    const text = greeting + bodies[key] + (ownerContact ? "\nДля связи: " + ownerContact : "");
    const links = contactLinks(contact.trim(), text);
    return <Template key={key} title={templates[key]} text={text} actions={<>
      {links.telegram && <ActionLink href={links.telegram} size="sm" target="_blank" rel="noreferrer">Telegram</ActionLink>}
      {links.whatsapp && <ActionLink href={links.whatsapp} size="sm" target="_blank" rel="noreferrer">WhatsApp</ActionLink>}
      <CopyText text={text} />
    </>} />;
  }
  return <Section id="outreach" title="Что написать" icon="send">
    {card(suggested)}
    <Disclosure quiet summary="Другие тексты">{(Object.keys(templates) as TemplateKey[]).filter(key => key !== suggested).map(card)}</Disclosure>
  </Section>;
}

export function Touches({ rows, id, target }: { rows: Touch[]; id: string; target: "cabinet_id" | "lead_id" }) {
  return <Section title="Касания" icon="clock" count={rows.length} className={rows.length ? undefined : "adm-touch-empty"}>
    {rows.length ? <EventFeed label="История касаний" items={rows.map(r => ({
      icon: "send", when: day(r.created_at) + " · " + contactMedia[r.medium], text: r.note,
    }))} /> : <div className="adm-desktop"><Empty title="Касаний пока нет" /></div>}
    <Disclosure id="new-touch" quiet summary="Записать касание">
      <AdminForm op="touch" label="Записать касание" create>
        <Hidden name={target} value={id} />
        <Pick name="medium" label="Канал" values={contactMedia} value="call" />
        <TextBox name="note" label="О чём договорились" maxLength={1000} required />
      </AdminForm>
    </Disclosure>
  </Section>;
}
