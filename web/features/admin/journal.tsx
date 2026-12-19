import { ActionLink, Button, Disclosure, Empty, Icon, PageHeader, Section } from "../../components/ui";
import { Diff } from "../../components/ui/insight";
import { readDashboard } from "./data";
import { DateField, Frame, Pick, Views } from "./parts";
import {
  day,
  today,
  money,
  tiers,
  states,
  stages,
  inboxStates,
  cabinetLabels,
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
  month_goals: "Цель месяца", task_states: "Дело", touches: "Касание", service_expenses: "Расход сервиса",
  promotions: "Промокод", ideas: "Идея", ops_observations: "Состояние системы",
};
const auth: Record<string, string> = {
  "cabinet.tier": "Косметолог изменил версию",
  "owner.login": "Вход владельца",
  "owner.password": "Установка пароля",
  "owner.logout": "Выход владельца",
  "owner.profile": "Имя владельца изменено",
  "owner.otp": "Второй шаг входа изменён",
  "owner.sessions_end": "Завершение сессий",
  "owner.invite": "Выдана ссылка для установки пароля",
};
/** Кто сделал — по-человечески: служебные имена базы заменяются словами. */
function who(actor: string) {
  if (actor === "glow_app") return "косметолог в кабинете";
  if (actor === "postgres" || actor === "glow_admin" || actor === "service_role") return "система";
  return actor;
}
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
const journalSubjects: Record<string, string> = {
  tariffs: "тариф", subscriptions: "подписку", payments: "оплату", leads: "карточку лида",
  invitations: "приглашение", cabinet_notes: "заметку о кабинете", blocks: "доступ в кабинет",
  news: "новость", inbox_states: "статус сообщения", flags: "доступность функции",
  settings: "настройки сервиса", saved_filters: "набор фильтров", month_goals: "цель месяца",
  task_states: "состояние дела", touches: "касание", service_expenses: "расход",
  promotions: "промокод", ideas: "идею", ops_observations: "данные о состоянии системы",
};
const journalActions: Record<string, [string, string, string?]> = {
  "owner.login": ["вошёл", "в панель", "вошла"],
  "owner.logout": ["вышел", "из панели", "вышла"],
  "owner.password": ["задал", "пароль"],
  "owner.profile": ["изменил", "имя в профиле"],
  "owner.otp": ["изменил", "второй шаг входа"],
  "owner.sessions_end": ["завершил", "сессии"],
  "owner.invite": ["создал", "ссылку для установки пароля"],
  "cabinet.tier": ["сменил", "версию"],
};

function describeMobile(row: Journal, cabinet: string | undefined) {
  const actor = row.actor === "glow_app" ? "Косметолог" : who(row.actor);
  const actorName = actor === "система" ? "Система" : actor;
  const sentence = (verb: string, rest: string, feminine = verb + "а") =>
    actorName + " " + (actorName === "Система" ? feminine : verb) + " " + rest;
  const place = cabinet ? " для кабинета «" + cabinet + "»" : "";
  const action = journalActions[row.action];
  if (action) return sentence(action[0], action[1] + place, action[2]);
  const [object, change] = row.action.split(".");
  const { after, before, ...d } = row.details;
  const trialUntil = after?.trial_until;
  if (object === "subscriptions" && typeof trialUntil === "string" &&
    (typeof before?.trial_until !== "string" || trialUntil > before.trial_until)) {
    return sentence(before?.trial_until ? "продлил" : "назначил",
      "пробный срок" + (cabinet ? " кабинету «" + cabinet + "»" : "") + " до " + day(trialUntil, true));
  }
  if (object === "subscriptions" && change !== "delete" && typeof after?.paid_until === "string" &&
    after.paid_until !== before?.paid_until) {
    return sentence("продлил", "подписку" + place + " до " + day(after.paid_until, true));
  }
  if (object === "payments" && typeof d.amount_sum === "number") {
    const amount = "оплату" + place + " на " + money(Math.abs(d.amount_sum));
    return after?.reversal_of || d.amount_sum < 0
      ? sentence("исправил", amount)
      : sentence("внёс", amount, "внесла");
  }
  if (object === "blocks" && typeof d.blocked === "boolean")
    return sentence(d.blocked ? "закрыл" : "открыл", "вход" + place);
  if (object === "news" && after?.published === true && before?.published !== true)
    return sentence("опубликовал", "новость");
  if (object === "inbox_states" && after?.status === "resolved" && before?.status !== "resolved")
    return sentence("закрыл", "обращение" + place);
  const verb = change === "insert" ? "добавил" : change === "delete" ? "удалил" : "изменил";
  return sentence(verb, (journalSubjects[object] || "запись") + place);
}

export async function JournalScreen({ params }: { params: Record<string, string | undefined> }) {
  const {journal:all, cabinets:cabs} = await readDashboard("journal","cabinets");
  const kind = ["all", "access"].includes(params.kind || "") ? params.kind! : "changes";
  const sections = { "": "Все разделы", ...objects, owner: "Доступ", cabinet: "Кабинет" };
  const verbs = { "": "Любое действие", insert: "Создание", update: "Изменение", delete: "Удаление",
    login: "Вход", logout: "Выход", password: "Установка пароля", invite: "Ссылка установки", tier: "Смена версии", otp: "Второй шаг", profile: "Имя владельца", sessions_end: "Завершение сессий" };
  // Записи служебных кабинетов (созданных тестами) скрыты так же, как сами кабинеты: если кабинета нет в списке панели —
  // нет и его записей. Переключатель «показывать служебные» в «Системе» возвращает и то и другое.
  const shown = new Set(cabs.map(c => c.cabinet_id));
  const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent", year: "numeric", month: "2-digit", day: "2-digit" });
  const events = all.filter(event => !event.cabinet_id || shown.has(event.cabinet_id)).filter(event => {
    const [section, verb] = event.action.split(".");
    const local = params.from || params.to ? dayFormat.format(new Date(event.occurred_at)) : "";
    return (kind === "all" || (kind === "access") === event.action.startsWith("owner."))
      && (!params.section || params.section === section) && (!params.verb || params.verb === verb)
      && (!params.from || local >= params.from) && (!params.to || local <= params.to);
  });
  const pageUrl = (page: number) => "/admin/log?" + new URLSearchParams(
    Object.entries({ ...params, kind, page: String(page) }).filter((field): field is [string, string] => typeof field[1] === "string"),
  );
  const labels = cabinetLabels(cabs);
  const names = new Map(cabs.map((c) => [c.cabinet_id, labels.label(c)]));
  const size = 40,
    pages = Math.max(1, Math.ceil(events.length / size)),
    page = Math.min(pages, Math.max(1, Number.parseInt(params.page || "1", 10) || 1));
  const monthFormat = new Intl.DateTimeFormat("ru-RU", {month:"long",year:"numeric",timeZone:"Asia/Tashkent"});
  const groups = new Map<string, Journal[]>();
  for (const event of events.slice((page - 1) * size, page * size)) {
    const month = monthFormat.format(new Date(event.occurred_at));
    if (!groups.has(month)) groups.set(month, []);
    groups.get(month)!.push(event);
  }
  return (
    <Frame section="log">
      <PageHeader
        title="Журнал"
        subtitle="Кто и когда изменил данные сервиса"
        actions={<a className="btn btn-secondary" href="/admin/log/export" download>Выгрузить журнал</a>}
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
      {/* Фильтры свёрнуты, пока не заданы: лента — главное на экране. */}
      <Disclosure quiet summary="Фильтры" open={!!(params.section || params.verb || params.from || params.to)}>
      <form className="adm-journal-filters" method="get">
        <input type="hidden" name="kind" value={kind} />
        <Pick name="section" label="Раздел" value={params.section} values={sections} />
        <Pick name="verb" label="Действие" value={params.verb} values={verbs} />
        <DateField name="from" label="С даты" value={params.from} max={params.to || today()} />
        <DateField name="to" label="По дату" value={params.to} min={params.from} max={today()} />
        <Button type="submit">Применить</Button>
      </form>
      </Disclosure>
      {!events.length && <Empty title="Действий пока нет" />}
      {Array.from(groups, ([month, rows]) => (
        <Section key={month} title={month} icon="table">
          <ul className="feed" aria-label="Действия владельца">
            {rows.map(row => {
              const icon = row.action.startsWith("payments.") ? "cash" :
                row.action.startsWith("owner.") ? "lock" : row.action.startsWith("subscriptions.") ? "card" : "edit";
              const time = new Date(row.occurred_at).toLocaleTimeString("ru-RU", {
                timeZone: "Asia/Tashkent", hour: "2-digit", minute: "2-digit",
              });
              return <li key={row.id}>
                <span className="feed-mark" aria-hidden="true"><Icon name={icon} /></span>
                <div className="stack-sm">
                  <div>
                    <div className="adm-desktop">
                      <p className="feed-text">{describe(row)}{row.cabinet_id && names.has(row.cabinet_id) && " · " + names.get(row.cabinet_id)}</p>
                      <p className="feed-when">{day(row.occurred_at)} · {time} · {who(row.actor)}</p>
                    </div>
                    <div className="adm-mobile">
                      <p className="feed-text">{describeMobile(row, row.cabinet_id ? names.get(row.cabinet_id) : undefined)}</p>
                      <p className="feed-when">{day(row.occurred_at)} · {time}</p>
                    </div>
                  </div>
                  <JournalDiff row={row} />
                </div>
              </li>;
            })}
          </ul>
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

const fieldLabels: Record<string, string> = { tier: "Версия", status: "Статус", stage: "Стадия",
  blocked: "Блокировка", enabled: "Доступ", published: "Публикация", title: "Заголовок", feature: "Функция",
  amount_sum: "Сумма", price_sum: "Цена", agreed_price_sum: "Индивидуальная цена",
  paid_until: "Оплачено до", trial_until: "Пробный до", paid_on: "Дата оплаты", method: "Способ",
  trial_days: "Пробных дней", period_months: "Месяцев в периоде", due_on: "Дата следующего дела",
  invite_only: "По приглашению", self_tier: "Самостоятельная смена версии", downgrade_expired: "Смена версии после срока",
  show_internal: "Показывать служебные", reversal_of: "Обратная запись", tag: "Метка",
  billing_months: "Оплаченный период, мес.", annual_price_sum: "Цена за год", effective_mrr: "Доход в месяц",
  loss_reason: "Причина отказа", due_time: "Время", category: "Категория", incurred_on: "Дата расхода",
  discount: "Скидка, %", valid_until: "Срок действия", medium: "Канал", done: "Сделано", snooze_until: "Отложено до",
  cabinet_goal: "Цель по кабинетам", income_goal_sum: "Цель по доходу", month: "Месяц", service_name: "Сервис",
  deployed_at: "Время публикации", deployed_version: "Версия публикации", backup_at: "Резервная копия",
  vercel_requests: "Вызовы Vercel", vercel_transfer_mb: "Трафик Vercel", measured_on: "Дата замера",
};

function JournalDiff({ row }: { row: Journal }) {
  const before = row.details.before ?? {};
  const after = row.details.after ?? {};
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(key => before[key] !== after[key]);
  if (!keys.length) return null;
  function format(key: string, value: string | number | boolean | null | undefined) {
    if (value == null) return "—";
    if (typeof value === "boolean") return value ? "Да" : "Нет";
    if (typeof value === "number") return key.endsWith("_sum") ? money(value) : String(value);
    if (key === "tier") return tiers[value as Tier] ?? value;
    if (key === "stage") return stages[value as keyof typeof stages] ?? value;
    if (key === "status") return states[value as keyof typeof states] ?? inboxStates[value as keyof typeof inboxStates] ?? value;
    if (key.endsWith("_until") || key.endsWith("_on")) return day(value);
    return value;
  }
  return <Disclosure quiet summary="Было → стало">
    <Diff label="Изменённые поля" rows={keys.map(key => ({
      field: fieldLabels[key] ?? key, before: format(key, before[key]), after: format(key, after[key]),
    }))} />
  </Disclosure>;
}
