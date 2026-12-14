import { ActionLink, Disclosure, Empty, Input, PageHeader, Section, Tag } from "../../components/ui";
import { BoardCard, Funnel, KpiStrip, StatusBoard } from "../../components/ui/insight";
import { readAdmin } from "./data";
import { AdminForm } from "./form";
import { DateField, Frame, Hidden, Pick, TextBox, Views } from "./parts";
import { today, addDays, day, tiers, stages, cabinetUrl, type Sales, type Lead, type Billing } from "./model";
import { InvitationTerms } from "./invitation-terms";
import { InviteLink } from "./invite-link";
import Link from "next/link";

export function LeadEditor({ lead }: { lead?: Lead }) {
  return (
    <Section
      title={lead ? "Данные лида" : "Новый лид"}
      className={lead ? "adm-lead-edit" : undefined}
      icon="tag"
      action={
        <ActionLink href="/admin/sales" variant="ghost">
          Закрыть
        </ActionLink>
      }
    >
      <AdminForm op="lead" label={lead ? "Сохранить лида" : "Добавить лида"} create={!lead} phoneSave={!!lead}>
        {lead && <Hidden name="id" value={lead.id} />}
        <div className="adm-cols adm-cols-even adm-lead-fields">
          <div className="adm-lead-data">
            {lead && <h3 className="adm-mobile">Данные</h3>}
            <Input label="Имя лида" name="name" required maxLength={120} defaultValue={lead?.name} />
            <Input label="Контакт" name="contact" required maxLength={200} defaultValue={lead?.contact} />
            <Input label="Источник" name="source" maxLength={200} defaultValue={lead?.source} />
            <Pick label="Стадия" name="stage" values={stages} value={lead?.stage || "new"} />
          </div>
          <div className="adm-lead-next">
            {lead && <h3 className="adm-mobile">Следующий шаг</h3>}
            <Input label="Следующее действие" name="next_action" defaultValue={lead?.next_action} />
            <DateField label="Дата действия" name="due_on" value={lead?.due_on} />
            <Input label="Время показа или звонка" type="time" name="due_time" defaultValue={lead?.due_time?.slice(0, 5)} />
          </div>
        </div>
        <div className="adm-lead-data-extra">
          {lead?.stage === "lost" ? (
            <TextBox name="loss_reason" label="Причина отказа" value={lead?.loss_reason} maxLength={500} />
          ) : (
            <Disclosure quiet summary="Причина отказа">
              <TextBox name="loss_reason" label="Причина отказа" value={lead?.loss_reason} maxLength={500} />
            </Disclosure>
          )}
          <TextBox label="Заметка о лиде" name="note" value={lead?.note} />
        </div>
      </AdminForm>
      {lead && (
        <div className="row">
          {lead.cabinet_id ? (
            <ActionLink href={cabinetUrl(lead.cabinet_id)}>Открыть кабинет</ActionLink>
          ) : (
            <ActionLink href={"/admin/sales?invite=new&for=" + lead.id}>Пригласить лида</ActionLink>
          )}
        </div>
      )}
    </Section>
  );
}
export async function SalesScreen({ params }: { params: Record<string, string | undefined> }) {
  const [s, b] = await Promise.all([readAdmin<Sales>("sales"), readAdmin<Billing>("payments")]);
  const date = today(),
    view = params.invite ? "invitations" : params.view || "board",
    lead = s.leads.find((l) => l.id === params.lead);
  const open = s.leads.filter((l) => l.stage !== "paid" && l.stage !== "lost"),
    paid = s.leads.filter((l) => l.stage === "paid");
  const overdue = (lead: Lead) => !!(lead.due_on && lead.due_on < date && open.includes(lead));
  const byUrgency = (a: Lead, b: Lead) => Number(overdue(b)) - Number(overdue(a))
    || (overdue(a) && overdue(b) ? a.due_on!.localeCompare(b.due_on!) : 0);
  const activeStage = Object.entries(stages).find(([key]) => key === params.stage);
  const tableRows = activeStage ? s.leads.filter(l => l.stage === activeStage[0]).sort(byUrgency) : s.leads;
  const dueLabel = (lead: Lead) => {
    if (!lead.due_on) return "";
    const label = lead.due_on === date ? "Сегодня" : lead.due_on === addDays(date, 1) ? "Завтра"
      : day(lead.due_on, lead.due_on.slice(0, 4) === date.slice(0, 4));
    return [label, lead.due_time?.slice(0, 5)].filter(Boolean).join(" · ");
  };
  const stageColumns = Object.entries(stages).map(([key, label]) => {
    const leads = s.leads.filter(l => l.stage === key).sort(byUrgency);
    return {
      key, label, more: "/admin/sales?view=table&stage=" + key,
      items: leads.map(l => (
        <BoardCard key={l.id} title={l.name}
          sub={[l.source, l.contact && !l.contact.includes("@") ? l.contact : null].filter(Boolean).join(" · ") || "Источник не указан"}
          next={l.next_action || l.due_on ? <span className="board-task">
            {l.next_action && <span>{l.next_action}</span>}
            {l.due_on && <time dateTime={l.due_on}>{dueLabel(l)}</time>}
          </span> : undefined}
          due={overdue(l) ? "late" : l.due_on === date && open.includes(l) ? "today" : undefined}
          href={"/admin/sales/leads/" + l.id} />
      )),
    };
  });
  const sources = new Map<string, { paid: number; all: number }>();
  for (const lead of s.leads) {
    const source = lead.source || "Не указан";
    const counts = sources.get(source) ?? { paid: 0, all: 0 };
    sources.set(source, { all: counts.all + 1, paid: counts.paid + (lead.stage === "paid" ? 1 : 0) });
  }
  const names = new Map(b.subscriptions.map((c) => [c.cabinet_id, c.cabinet_title || c.owner_name || "Кабинет"])),
    leads = new Map(s.leads.map((l) => [l.id, l]));
  return (
    <Frame section="sales">
      <PageHeader
        title="Продажи"
        subtitle={
          "В работе " +
          open.length +
          " · действий на сегодня и раньше " +
          open.filter((l) => l.due_on && l.due_on <= date).length
        }
        actions={
          <>
            <ActionLink href="/admin/sales?invite=new" icon="link" aria-label="Приглашение">
              Приглашение
            </ActionLink>
            <ActionLink href="/admin/sales?lead=new" variant="primary" icon="plus" aria-label="Новый лид">
              Новый лид
            </ActionLink>
          </>
        }
      >
        <Views
          label="Вид продаж"
          current={view}
          links={[
            { key: "board", name: "Доска", href: "/admin/sales" },
            { key: "table", name: "Таблица", href: "/admin/sales?view=table" },
            { key: "invitations", name: "Приглашения", href: "/admin/sales?view=invitations" },
          ]}
        />
      </PageHeader>
      {(lead || params.lead === "new") && <LeadEditor key={params.lead} lead={lead} />}
      <Disclosure quiet summary="Вставить список лидов">
        <AdminForm op="lead_import" label="Добавить список" create confirmation="Добавить лидов из всех строк?">
          <p className="small muted">Один лид на строку. Имя, контакт и источник через точку с запятой. Источник можно пропустить.</p>
          <TextBox label="Список лидов" name="rows" required maxLength={8000} />
        </AdminForm>
      </Disclosure>
      {params.invite === "new" && (
        <Section title="Новое приглашение" icon="link">
          <AdminForm
            op="invitation"
            label="Создать приглашение"
            create
            confirmation="Создать одноразовое приглашение с выбранной версией и сроком?"
          >
            <div className="adm-cols adm-cols-even">
              <Pick
                label="Лид"
                name="lead_id"
                value={params.for}
                values={{
                  "": "Без привязки к лиду",
                  ...Object.fromEntries(
                    s.leads.filter((l) => !l.cabinet_id).map((l) => [l.id, l.name + " · " + l.contact]),
                  ),
                }}
              />
              <InvitationTerms tariffs={b.tariffs} />
              <DateField
                label="Приглашение действует до"
                name="valid_until"
                value={addDays(date, 7)}
                required
                min={date}
              />
            </div>
          </AdminForm>
        </Section>
      )}
      {view === "invitations" ? (
        <Section title="Приглашения" icon="link" count={s.invitations.length}>
          {!s.invitations.length && <Empty title="Приглашений пока нет" />}
          <ul className="list">
            {s.invitations.map((i) => (
              <li key={i.id} className="lrow">
                <div className="lrow-main">
                  <b className="lrow-title">
                    {(i.lead_id && leads.get(i.lead_id)?.name) || "Без привязки к лиду"} · {tiers[i.tier]}
                  </b>
                  <span className="lrow-sub">
                    Пробный срок {i.trial_days} дн. · до {day(i.valid_until)}
                  </span>
                  {i.used_by ? (
                    <ActionLink href={cabinetUrl(i.used_by)} variant="ghost" size="sm">
                      Кабинет · {names.get(i.used_by) || "зарегистрирован"}
                    </ActionLink>
                  ) : i.valid_until < date ? (
                    <Tag>Истекло</Tag>
                  ) : (
                    <InviteLink code={i.code} />
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Section>
      ) : view === "table" ? (
        <Section title={activeStage ? `Лиды · ${activeStage[1]}` : "Лиды"} icon="table" count={tableRows.length}
          action={activeStage && <ActionLink href="/admin/sales?view=table" variant="ghost">Все стадии</ActionLink>}>
          <div className="admin-table">
            <table>
              <thead>
                <tr>
                  {["Имя", "Контакт", "Источник", "Стадия", "Следующий шаг"].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tableRows.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <Link className="btn btn-ghost btn-sm" href={"/admin/sales/leads/" + l.id}>
                        {l.name}
                      </Link>
                    </td>
                    <td data-field="Контакт">{l.contact}</td>
                    <td data-field="Источник">{l.source || "—"}</td>
                    <td data-field="Стадия">{stages[l.stage]}</td>
                    <td data-field="Следующий шаг">{[l.next_action, dueLabel(l)].filter(Boolean).join(" · ") || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      ) : (
        <div className="adm-sales-stages"><StatusBoard label="Лиды по статусам" columns={stageColumns} /></div>
      )}
      <div className="adm-cols adm-cols-even">
        <Section title="Итоги продаж" icon="bars">
          <KpiStrip
            label="Итоги продаж"
            items={[
              { label: "Лидов", value: s.leads.length },
              {
                label: "Дошли до оплаты",
                value: paid.length,
                note: s.leads.length ? Math.round((100 * paid.length) / s.leads.length) + " % лидов" : "—",
              },
            ]}
          />
        </Section>
        <Section title="Регистрация" icon="lock">
          <p>{s.invite_only ? "Только по приглашению" : "Открыта всем"}</p>
          <Disclosure summary="Изменить регистрацию">
            <AdminForm
              op="settings"
              label="Сохранить режим регистрации"
              confirmation="Изменить условия регистрации новых кабинетов?"
            >
              <Pick
                label="Кто может создать кабинет"
                name="invite_only"
                value={String(s.invite_only)}
                values={{ false: "Все", true: "Только по приглашению" }}
              />
            </AdminForm>
          </Disclosure>
        </Section>
      </div>
      <Section title="Конверсия по источникам" icon="bars" description="Число лидов, дошедших до каждой стадии; следующая включает предыдущие">
        <div className="adm-cols adm-cols-even">
        <dl className="facts">{[...sources].sort(([, a], [, b]) => b.paid - a.paid).map(([name, n]) =>
          <div key={name}><dt>{name}</dt><dd>{n.paid} из {n.all} оплатили · {Math.round(100 * n.paid / n.all)}%</dd></div>)}</dl>
        <Funnel label="Воронка продаж" steps={(["new", "demo", "trial", "paid"] as const).map(key => ({
          label: { new: "Лиды", demo: "Дошли до показа", trial: "Попробовали", paid: "Оплатили" }[key],
          value: s.funnel[key],
        }))} />
        </div>
      </Section>
    </Frame>
  );
}
