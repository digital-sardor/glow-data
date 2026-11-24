import { ActionLink, Disclosure, Empty, Input, PageHeader, Section, Tag } from "../../components/ui";
import { BoardCard, KpiStrip, Shares, StatusBoard } from "../../components/ui/insight";
import { readAdmin } from "./data";
import { AdminForm } from "./form";
import { DateField, Frame, Hidden, Pick, TextBox, Views } from "./parts";
import { today, addDays, day, tiers, stages, cabinetUrl, type Sales, type Lead, type Billing } from "./model";
import { InvitationTerms } from "./invitation-terms";
import { InviteLink } from "./invite-link";
import Link from "next/link";

function LeadEditor({ lead }: { lead?: Lead }) {
  return (
    <Section
      title={lead ? lead.name : "Новый лид"}
      icon="tag"
      action={
        <ActionLink href="/admin/sales" variant="ghost">
          Закрыть
        </ActionLink>
      }
    >
      <AdminForm op="lead" label={lead ? "Сохранить лида" : "Добавить лида"} create={!lead}>
        {lead && <Hidden name="id" value={lead.id} />}
        <div className="adm-cols adm-cols-even">
          <Input label="Имя лида" name="name" required maxLength={120} defaultValue={lead?.name} />
          <Input label="Контакт" name="contact" required maxLength={200} defaultValue={lead?.contact} />
          <Input label="Источник" name="source" maxLength={200} defaultValue={lead?.source} />
          <Pick label="Стадия" name="stage" values={stages} value={lead?.stage || "new"} />
          <Input label="Следующее действие" name="next_action" defaultValue={lead?.next_action} />
          <DateField label="Дата действия" name="due_on" value={lead?.due_on} />
        </div>
        <TextBox label="Заметка о лиде" name="note" value={lead?.note} />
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
  const sources = new Map<string, number>();
  for (const l of paid) sources.set(l.source || "Не указан", (sources.get(l.source || "Не указан") || 0) + 1);
  const names = new Map(b.subscriptions.map((c) => [c.cabinet_id, c.email])),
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
            <ActionLink href="/admin/sales?invite=new" icon="link">
              Приглашение
            </ActionLink>
            <ActionLink href="/admin/sales?lead=new" variant="primary" icon="plus">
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
        <Section title="Лиды" icon="table" count={s.leads.length}>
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
                {s.leads.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <Link className="btn btn-ghost btn-sm" href={"/admin/sales?view=table&lead=" + l.id}>
                        {l.name}
                      </Link>
                    </td>
                    <td>{l.contact}</td>
                    <td>{l.source || "—"}</td>
                    <td>{stages[l.stage]}</td>
                    <td>{[l.next_action, l.due_on && day(l.due_on)].filter(Boolean).join(" · ") || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      ) : (
        <StatusBoard
          label="Лиды по статусам"
          columns={Object.entries(stages).map(([key, label]) => ({
            key,
            label,
            items: s.leads
              .filter((l) => l.stage === key)
              .map((l) => (
                <BoardCard
                  key={l.id}
                  title={l.name}
                  sub={[l.source, l.contact].filter(Boolean).join(" · ")}
                  next={[l.next_action, l.due_on && day(l.due_on)].filter(Boolean).join(" · ") || undefined}
                  due={
                    l.due_on && open.includes(l) && l.due_on <= date ? (l.due_on < date ? "late" : "today") : undefined
                  }
                  href={"/admin/sales?lead=" + l.id}
                />
              )),
          }))}
        />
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
          {paid.length > 0 && (
            <Shares
              label="Источники оплативших лидов"
              rows={Array.from(sources, ([key, count]) => ({
                key,
                label: key + " · " + count,
                value: Math.round((100 * count) / paid.length),
              })).sort((a, b) => b.value - a.value)}
            />
          )}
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
    </Frame>
  );
}
