import { ActionLink, Empty, PageHeader, Section } from "../../components/ui";
import { EventFeed } from "../../components/ui/insight";
import { readAdmin } from "./data";
import { Frame, Views } from "./parts";
import {
  day,
  money,
  tiers,
  states,
  stages,
  inboxStates,
  type Cabinet,
  cabinetName,
  type Journal,
  type Tier,
} from "./model";
import { features, type FeatureKey } from "../../lib/features";
const objects: Record<string, string> = {
  tariffs: "Тариф",
  subscriptions: "Подписка",
  payments: "Оплата",
  leads: "Лид",
  invitations: "Приглашение",
  cabinet_notes: "Заметка кабинета",
  blocks: "Вход в кабинет",
  news: "Новость",
  inbox_states: "Разбор сообщения",
  flags: "Правило функции",
  settings: "Настройки",
  saved_filters: "Набор фильтров",
};
const auth: Record<string, string> = {
  "cabinet.tier": "Косметолог изменил версию",
  "owner.login": "Вход владельца",
  "owner.password": "Установка пароля",
  "owner.logout": "Выход владельца",
  "owner.invite": "Выдана ссылка для установки пароля",
};
function describe(row: Journal) {
  if (auth[row.action]) return auth[row.action];
  const [obj, change] = row.action.split("."),
    d = row.details;
  const labels: Record<string, string> = obj === "inbox_states" ? inboxStates : states;
  const details = [
    d.tier && tiers[d.tier as Tier],
    d.status && (labels[String(d.status)] || d.status),
    d.stage && stages[d.stage as keyof typeof stages],
    d.feature && (features[d.feature as FeatureKey]?.title || d.feature),
    typeof d.enabled === "boolean" && (d.enabled ? "Включено" : "Выключено"),
    typeof d.blocked === "boolean" && (d.blocked ? "Заблокирован" : "Разрешён"),
    typeof d.amount_sum === "number" && money(d.amount_sum),
    typeof d.published === "boolean" && (d.published ? "Опубликовано" : "Черновик"),
  ].filter(Boolean);
  const verb =
    ({ insert: "новая запись", update: "изменение", delete: "удаление" } as Record<string, string>)[change] || change;
  return [objects[obj] || obj, verb, ...details].join(" · ");
}
export async function JournalScreen({ params }: { params: Record<string, string | undefined> }) {
  const [all, cabs] = await Promise.all([readAdmin<Journal[]>("journal"), readAdmin<Cabinet[]>("cabinets")]);
  const kind = ["all", "access"].includes(params.kind || "") ? params.kind! : "changes";
  const events = all.filter((event) => kind === "all" || (kind === "access") === event.action.startsWith("owner."));
  const pageUrl = (page: number) => "/admin/log?kind=" + kind + "&page=" + page;
  const names = new Map(cabs.map((c) => [c.cabinet_id, cabinetName(c)]));
  const size = 40,
    pages = Math.max(1, Math.ceil(events.length / size)),
    page = Math.min(pages, Math.max(1, Number.parseInt(params.page || "1", 10) || 1));
  const groups = new Map<string, Journal[]>();
  for (const event of events.slice((page - 1) * size, page * size)) {
    const month = new Date(event.occurred_at).toLocaleDateString("ru-RU", {
      month: "long",
      year: "numeric",
      timeZone: "Asia/Tashkent",
    });
    if (!groups.has(month)) groups.set(month, []);
    groups.get(month)!.push(event);
  }
  return (
    <Frame section="log">
      <PageHeader
        title="Журнал"
        subtitle="Кто и когда изменил данные сервиса"
        actions={<ActionLink href="/admin/system">Настройки</ActionLink>}
      >
        <Views
          label="Тип действий"
          current={kind}
          links={[
            { key: "changes", name: "Изменения", href: "/admin/log" },
            { key: "access", name: "Доступ", href: "/admin/log?kind=access" },
            { key: "all", name: "Все", href: "/admin/log?kind=all" },
          ]}
        />
      </PageHeader>
      {!events.length && <Empty title="Действий пока нет" />}
      {Array.from(groups, ([month, rows]) => (
        <Section key={month} title={month} icon="table">
          <EventFeed
            label="Действия владельца"
            items={rows.map((r) => ({
              when: [
                day(r.occurred_at),
                new Date(r.occurred_at).toLocaleTimeString("ru-RU", {
                  timeZone: "Asia/Tashkent",
                  hour: "2-digit",
                  minute: "2-digit",
                }),
                r.actor,
              ].join(" · "),
              // Значок по смыслу записи: деньги, вход и доступ, подписка — остальное карандашом.
              icon: r.action.startsWith("payments.") ? "cash" : r.action.startsWith("owner.") || /password|link|login|access/.test(r.action) ? "lock" : r.action.startsWith("subscriptions.") ? "card" : "edit",
              text: (
                <>
                  {describe(r)}
                  {r.cabinet_id && names.has(r.cabinet_id) && <span> · {names.get(r.cabinet_id)}</span>}
                </>
              ),
            }))}
          />
        </Section>
      ))}
      {pages > 1 && (
        <div className="row">
          {page > 1 && <ActionLink href={pageUrl(page - 1)}>Новее</ActionLink>}
          <span>
            Страница {page} из {pages}
          </span>
          {page < pages && <ActionLink href={pageUrl(page + 1)}>Раньше</ActionLink>}
        </div>
      )}
    </Frame>
  );
}
