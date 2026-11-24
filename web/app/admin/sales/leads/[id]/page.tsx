import { notFound } from "next/navigation";
import { ActionLink, Empty, PageHeader, Section } from "../../../../../components/ui";
import { EventFeed } from "../../../../../components/ui/insight";
import { readAdmin } from "../../../../../features/admin/data";
import { day, stages, type LeadDetail, type System } from "../../../../../features/admin/model";
import { Outreach, Touches } from "../../../../../features/admin/outreach";
import { Frame } from "../../../../../features/admin/parts";
import { LeadEditor } from "../../../../../features/admin/sales";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) notFound();
  const [lead, { settings }] = await Promise.all([readAdmin<LeadDetail | null>("lead", id), readAdmin<System>("system")]);
  if (!lead) notFound();
  return <Frame section="sales">
    <PageHeader title={lead.name} subtitle={[stages[lead.stage], lead.source, lead.contact].filter(Boolean).join(" · ")}
      back="/admin/sales" backLabel="К продажам"
      actions={!lead.cabinet_id && <ActionLink variant="primary" href={"/admin/sales?invite=new&for=" + id}>Выдать пробный</ActionLink>} />
    {lead.due_on && <Section title="Следующий шаг" icon="clock">
      <p>{lead.next_action || "Связаться с лидом"} · {day(lead.due_on)} {lead.due_time?.slice(0, 5)}</p>
    </Section>}
    <div className="adm-cols">
      <div className="admin-stack">
        <Outreach name={lead.name} contact={lead.contact} service={settings.service_name} ownerContact={settings.owner_contact} />
        <Touches rows={lead.touches} id={id} target="lead_id" />
        <Section title="История лида" icon="table">
          {lead.history.length ? <EventFeed label="История лида" items={lead.history.map(event => ({
            icon: "clock", when: day(event.when), text: event.action === "invitations.used" ? "Кабинет зарегистрирован по приглашению" :
              event.action === "invitations.created" ? "Выдано приглашение" :
              event.action === "leads.created" ? "Лид добавлен" : event.stage ? stages[event.stage] : "Карточка изменена",
          }))} /> : <Empty title="Изменений ещё не было" />}
        </Section>
      </div>
      <LeadEditor lead={lead} />
    </div>
  </Frame>;
}
