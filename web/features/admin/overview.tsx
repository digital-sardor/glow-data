import { ActionLink, Disclosure, Empty, Input, PageHeader, Section } from "../../components/ui";
import { LineChart } from "../../components/ui/charts";
import { ActionList, ActionItem } from "../../components/ui/cards";
import { Brief, KpiStrip, Funnel, Goal } from "../../components/ui/insight";
import Link from "next/link";
import { OwnerPriorities } from "./owner-insights";
import { OwnerStart } from "./owner-start";
import { AdminForm } from "./form";
import { TaskActions } from "./task-actions";
import { Frame, ListRow } from "./parts";
import { readAdmin } from "./data";
import {
  cabinetUrl,
  cabinetLabels,
  type Cabinet,
  day,
  money,
  today,
  type Billing,
  type Inbox,
  type Overview,
  type Sales,
  type Week,
} from "./model";

export function GrowthChart({ weeks, cabinet = false }: { weeks: Week[]; cabinet?: boolean }) {
  const rows = weeks.slice(-12);
  return (
    <LineChart
      labels={rows.map((w) => day(w.week, true))}
      unit={cabinet ? ["приём", "приёма", "приёмов"] : ["кабинет", "кабинета", "кабинетов"]}
      whole
      partialLast
      height={200}
      caption="По неделям, последняя неделя ещё идёт"
      series={
        cabinet
          ? [{ label: "Приёмы", color: "var(--s1)", area: true, values: rows.map((w) => w.visits) }]
          : [
              { label: "Работали", color: "var(--s1)", values: rows.map((w) => w.active) },
              { label: "Зарегистрировались", color: "var(--s3)", values: rows.map((w) => w.registrations) },
            ]
      }
    />
  );
}
export function IncomeChart({ months }: { months: Billing["monthly"] }) {
  if (months.some((m) => m.income_sum < 0))
    return (
      <ul className="list">
        {months.map((m) => (
          <ListRow key={m.month} title={day(m.month).slice(3)} end={money(m.income_sum)} />
        ))}
      </ul>
    );
  // Текущий месяц без поступлений не рисуем «обвалом» к нулю: он ещё идёт (A-090, B-039).
  const empty = months.length > 2 && months.at(-1)!.income_sum === 0;
  if (empty) months = months.slice(0, -1);
  return (
    <LineChart
      labels={months.map((m) =>
        new Date(m.month).toLocaleDateString("ru-RU", { month: "short", timeZone: "Asia/Tashkent" }).replace(".", ""),
      )}
      unit="млн сум"
      partialLast={!empty}
      height={180}
      caption={empty ? "Доход с учётом обратных записей; в текущем месяце поступлений пока нет" : "Доход с учётом обратных записей, текущий месяц ещё идёт"}
      series={[{ label: "Получено", color: "var(--income)", area: true, values: months.map((m) => m.income_sum) }]}
    />
  );
}
export function Activation({ f }: { f: Overview["funnel"] }) {
  return (
    <Funnel
      label="Воронка активации"
      steps={[
        { label: "Зарегистрировались", value: f.registered },
        { label: "Добавили клиентку", value: f.first_client },
        { label: "Закрыли первый приём", value: f.first_visit },
        { label: "Вернулись на второй неделе", value: f.returned_week_two },
      ]}
    />
  );
}
export async function OverviewScreen() {
  const [data, billing, sales, cabs, inbox] = await Promise.all([
    readAdmin<Overview>("overview"),
    readAdmin<Billing>("payments"),
    readAdmin<Sales>("sales"),
    readAdmin<Cabinet[]>("cabinets"),
    readAdmin<Inbox>("messages"),
  ]);
  const labels = cabinetLabels(cabs);
  const m = data.metrics;
  const leads = new Map(sales.leads.map((l) => [l.id, l.name])),
    directory = new Map(cabs.map((c) => [c.cabinet_id, c]));
  const reasons = {
    lead: "Лид",
    cabinet: "Связаться с кабинетом",
    trial: "Кончается пробный срок",
    overdue: "Оплата просрочена",
    message: "Новое сообщение",
  };
  const verbs = { lead: "К лиду", cabinet: "Написать", trial: "Продлить", overdue: "К оплате", message: "Разобрать" };
  function task(t: Overview["todo"][number]) {
    const href = {
      lead: "/admin/sales/leads/" + t.target,
      message: "/admin/inbox?cabinet=" + t.target,
      cabinet: cabinetUrl(t.target) + "#contact",
      trial: cabinetUrl(t.target) + "?edit=subscription#subscription",
      overdue: "/admin/billing?cabinet=" + t.target + "&renew=1#payment",
    }[t.kind];
    const cabinet = directory.get(t.target);
    const isRenewal = t.kind === "trial" || t.kind === "overdue";
    return (
      <ActionItem
        key={t.kind + t.id + t.source_day}
        icon={t.kind === "message" ? "send" : t.kind === "overdue" ? "debt" : t.kind === "lead" ? "tag" : "clock"}
        tone={t.kind === "overdue" ? "bad" : "accent"}
        title={t.kind === "lead" ? leads.get(t.target) || t.label : cabinet ? labels.label(cabinet) : t.label || "Кабинет"}
        secondary={<TaskActions task={t} />}
        amount={isRenewal ? (cabinet?.price_sum ?? undefined) : undefined}
        amountLabel={t.kind === "overdue" ? "за просроченный период" : "за продление"}
        reason={[reasons[t.kind], t.kind === "cabinet" || t.kind === "lead" ? t.label : "", day(t.day)]
          .filter(Boolean)
          .join(" · ")}
        action={
          <ActionLink href={href} size="sm">
            {verbs[t.kind]}
          </ActionLink>
        }
      />
    );
  }
  const now = today();
  const groups = [
    { label: "Сегодня", items: data.todo.filter(task => !task.day || task.day <= now) },
    { label: "На неделе", items: data.todo.filter(task => task.day && task.day > now) },
  ];
  // Несколько неоплат в группе — одна строка-сводка, поэтому и в счётчике это одно дело (P2: «Дела 50», а строк 20).
  const rowsIn = (items: Overview["todo"]) => {
    const owe = items.filter(t => t.kind === "overdue").length;
    return owe > 1 ? items.length - owe + 1 : items.length;
  };
  const [year, month, date] = now.split("-").map(Number);
  const pace = date / new Date(Date.UTC(year, month, 0)).getUTCDate();
  const difference = (value: number, past: number, period: string) =>
    (value - past > 0 ? "+" : "") + (value - past).toLocaleString("ru-RU") + " " + period;
  return (
    <Frame section="overview">
      <PageHeader
        title="Обзор"
        subtitle={new Date(now).toLocaleDateString("ru-RU", {
          weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Tashkent",
        })}
        actions={<ActionLink href="/admin/sales?lead=new" variant="primary" icon="plus">Новый лид</ActionLink>}
      />
      <div className="adm-overview-summary"><Brief when="Утренняя сводка">
        {m.registered_yesterday ? <>Вчера {plural(m.registered_yesterday, "зарегистрировался", "зарегистрировались", "зарегистрировались")} <b>{m.registered_yesterday} {plural(m.registered_yesterday, "кабинет", "кабинета", "кабинетов")}</b>. </> : "Вчера новых регистраций не было. "}
        {m.overdue ? <>Просрочили оплату <b>{m.overdue} {plural(m.overdue, "кабинет", "кабинета", "кабинетов")}</b> — это <b>{money(m.overdue_period_sum)}</b> за один период. </> : "Просроченных оплат нет. "}
        {data.unread ? <>Ждут ответа <Link href="/admin/inbox?status=new" prefetch={false}><b>{data.unread} {plural(data.unread, "сообщение", "сообщения", "сообщений")}</b></Link>.</> : "Новых сообщений нет."}
      </Brief>
      </div>
      <div className="adm-overview-numbers"><KpiStrip label="Сервис сейчас" items={[
        { label: "Регулярный доход", value: m.mrr_sum.toLocaleString("ru-RU"), unit: "сум", note: m.mrr_previous == null ? "В месяц по активным подпискам" : difference(m.mrr_sum, m.mrr_previous, "сум к началу месяца"), href: "/admin/billing?view=money" },
        { label: "Кабинеты", value: m.cabinets, note: "+" + m.new_30d + " за 30 дней", href: "/admin/cabinets" },
        { label: "Активны за 7 дней", value: m.active_7d, note: difference(m.active_7d, m.previous_active_7d, "к прошлым 7 дням"), href: "/admin/cabinets?set=active7" },
        { label: "Новые за 30 дней", value: m.new_30d, note: difference(m.new_30d, m.previous_new_30d, "к прошлым 30 дням"), href: "/admin/cabinets?set=new" },
        { label: "На Pro", value: m.pro, note: m.cabinets ? "из них зарегистрировались за 30 дней · " + m.new_pro_30d : undefined, href: "/admin/cabinets?set=pro" },
      ]} />
      </div>
      {!m.cabinets && <div className="adm-overview-numbers"><OwnerStart billing={billing} sales={sales} inbox={inbox} /></div>}
      <div className="adm-cols adm-overview-columns">
        <Section className="adm-overview-tasks" title="Дела" icon="plan" count={groups.reduce((sum, group) => sum + rowsIn(group.items), 0)}>
          {!data.todo.length && <Empty title="На ближайшую неделю дел нет" />}
          {groups.map(group => group.items.length > 0 && <div className="todo-group" key={group.label}>
            <h3 className="todo-head"><span>{group.label}</span><span className="count">{rowsIn(group.items)}</span></h3>
            {(() => {
              // Несколько неоплат — одна строка-сводка с переходом в «Оплаты», а не три одинаковые (круг Q2-2).
              const owe = group.items.filter(t => t.kind === "overdue");
              const rest = owe.length > 1 ? group.items.filter(t => t.kind !== "overdue") : group.items;
              const oweSum = owe.reduce((s, t) => s + (directory.get(t.target)?.price_sum ?? 0), 0);
              const shown = rest.slice(0, owe.length > 1 ? 2 : 3);
              return <>
                <ActionList label={group.label}>
                  {owe.length > 1 && <ActionItem key="owe" icon="debt" tone="bad"
                    title={"Просрочили оплату · " + owe.length + " " + plural(owe.length, "кабинет", "кабинета", "кабинетов")}
                    amount={oweSum || undefined} amountLabel="за просроченный период"
                    reason={(() => { // Три названия и «и ещё N» вместо абзаца из всех кабинетов (A-089, B-076).
                      const names = owe.map(t => { const c = directory.get(t.target); return c ? labels.label(c) : "Кабинет"; });
                      return names.slice(0, 3).join(", ") + (names.length > 3 ? ` и ещё ${names.length - 3}` : "");
                    })()}
                    action={<ActionLink href="/admin/billing" size="sm">К оплатам</ActionLink>} />}
                  {shown.map(task)}
                </ActionList>
                {rest.length > shown.length && <Disclosure quiet summary={"Ещё " + (rest.length - shown.length)}>
                  <ActionList label={"Другие дела · " + group.label}>{rest.slice(shown.length).map(task)}</ActionList>
                </Disclosure>}
              </>;
            })()}
          </div>)}
        </Section>
        <div className="stack">
        <OwnerPriorities rows={cabs} date={now} />
        <Section title="Цели на месяц" icon="line">
          {!data.goals?.cabinet_goal && !data.goals?.income_goal_sum && <p className="small muted">Задайте, сколько новых кабинетов и денег нужно за месяц, — панель покажет, успеваете ли вы.</p>}
          {data.goals?.cabinet_goal ? <Goal label="Новые кабинеты" value={m.new_month} target={data.goals.cabinet_goal} pace={pace} /> : null}
          {data.goals?.income_goal_sum ? <Goal label="Получено" value={Math.max(0, m.income_sum)} target={data.goals.income_goal_sum}
            pace={pace} unit="сум" note={m.income_sum < 0 ? "С учётом возвратов: " + money(m.income_sum) : undefined} /> : null}
          <Disclosure quiet summary={data.goals ? "Изменить цели" : "Задать цели"}>
            <AdminForm op="goal" label="Сохранить цели">
              <Input name="cabinet_goal" label="Новых кабинетов" type="number" min={0} max={2147483647} defaultValue={data.goals?.cabinet_goal ?? 0} required />
              <Input name="income_goal_sum" label="Получить за месяц, сум" inputMode="numeric" pattern="[0-9]+" defaultValue={data.goals?.income_goal_sum ?? 0} required />
            </AdminForm>
          </Disclosure>
        </Section>
        <Section title="Получено по месяцам" icon="finance" action={<ActionLink href="/admin/billing" variant="ghost" size="sm">Оплаты</ActionLink>}>
          <IncomeChart months={billing.monthly.slice(-6)} />
        </Section>
        {m.cabinets > 0 && <OwnerStart billing={billing} sales={sales} inbox={inbox} />}
        </div>
      </div>
      <Disclosure summary="Рост и активация кабинетов">
        <ActionLink href="/admin/product?view=growth" variant="ghost" size="sm">Удержание и отток</ActionLink>
        <div className="adm-cols adm-cols-even">
          <Section title="Регистрации и активность по неделям" icon="line"><GrowthChart weeks={data.weekly} /></Section>
          <Section title="Активация" icon="plan"><Activation f={data.funnel} /></Section>
        </div>
      </Disclosure>
    </Frame>
  );
}

function plural(n: number, one: string, few: string, many: string) {
  const a = Math.abs(n) % 10, b = Math.abs(n) % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
}
