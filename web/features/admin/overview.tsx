import { ActionLink, Disclosure, Empty, PageHeader, Section } from "../../components/ui";
import { LineChart } from "../../components/ui/charts";
import { ActionList, ActionItem } from "../../components/ui/cards";
import { KpiStrip, Funnel } from "../../components/ui/insight";
import { Frame, ListRow } from "./parts";
import { readAdmin } from "./data";
import { cabinetUrl, cabinetName, day, money, today, type Billing, type Overview, type Sales, type Week } from "./model";

export function GrowthChart({weeks, cabinet=false}: {weeks:Week[]; cabinet?:boolean}) {
  const rows = weeks.slice(-12);
  return <LineChart labels={rows.map(w=>day(w.week,true))} unit={cabinet ? "приёмов" : "кабинетов"} whole partialLast height={200}
    caption="По неделям, последняя неделя ещё идёт" series={cabinet
      ? [{label:"Приёмы",color:"var(--s1)",area:true,values:rows.map(w=>w.visits)}]
      : [{label:"Работали",color:"var(--s1)",values:rows.map(w=>w.active)}, {label:"Зарегистрировались",color:"var(--s3)",values:rows.map(w=>w.registrations)}]}/>;
}
export function IncomeChart({months}: {months:Billing["monthly"]}) {
  if (months.some(m=>m.income_sum<0)) return <ul className="list">{months.map(m=><ListRow key={m.month} title={day(m.month).slice(3)} end={money(m.income_sum)}/>)}</ul>;
  return <LineChart labels={months.map(m=>new Date(m.month).toLocaleDateString("ru-RU",{month:"short",year:"2-digit",timeZone:"Asia/Tashkent"}))}
    unit="млн сум" partialLast height={180} caption="Доход с учётом обратных записей, текущий месяц ещё идёт"
    series={[{label:"Получено", color:"var(--s1)", area:true, values:months.map(m=>m.income_sum)}]}/>;
}
export function Activation({f}: {f:Overview["funnel"]}) {
  return <Funnel label="Воронка активации" steps={[
    {label:"Зарегистрировались",value:f.registered},{label:"Назвали кабинет",value:f.named},{label:"Добавили клиентку",value:f.first_client},
    {label:"Закрыли первый приём",value:f.first_visit},{label:"Вернулись на второй неделе",value:f.returned_week_two},
  ]}/>;
}
export async function OverviewScreen() {
  const [data,billing,sales] = await Promise.all([readAdmin<Overview>("overview"), readAdmin<Billing>("payments"),readAdmin<Sales>("sales")]);
  const m = data.metrics;
  const leads = new Map(sales.leads.map(l=>[l.id,l.name])), names = new Map(billing.subscriptions.map(c=>[c.cabinet_id,c.email]));
  const reasons = {lead:"Лид",cabinet:"Связаться с кабинетом",trial:"Кончается пробный срок",overdue:"Оплата просрочена",message:"Новое сообщение"};
  function task(t:Overview["todo"][number],i:number) {
    const href = t.kind === "lead" ? "/admin/sales?lead="+t.target : t.kind === "message" ? "/admin/inbox?cabinet="+t.target : cabinetUrl(t.target);
    return <ActionItem key={i} icon={t.kind === "message" ? "send" : "clock"} tone={t.kind === "overdue" ? "bad" : "accent"}
      title={t.kind === "lead" ? leads.get(t.target) || t.label : t.kind === "trial" || t.kind === "overdue" ? t.label : names.get(t.target) || t.label}
      reason={[reasons[t.kind], t.kind === "cabinet" || t.kind === "lead" ? t.label : "", day(t.day)].filter(Boolean).join(" · ")}
      action={<ActionLink href={href} size="sm" variant="ghost">Открыть</ActionLink>}/>;
  }
  return <Frame section="overview"><PageHeader title="Обзор" subtitle={new Date(today()).toLocaleDateString("ru-RU",{weekday:"long",day:"numeric",month:"long",timeZone:"Asia/Tashkent"})}/>
    <div className="adm-cols">
      <Section title="Сегодня" icon="plan" className="adm-span-rows" count={data.todo.length}>
        {!data.todo.length && <Empty title="Срочных дел нет"/>}
        <ActionList label="Дела на сегодня">{data.todo.slice(0,5).map(task)}</ActionList>
        {data.todo.length>5 && <Disclosure summary={"Ещё дел · "+(data.todo.length-5)}><ActionList label="Остальные дела">{data.todo.slice(5).map(task)}</ActionList></Disclosure>}
      </Section>
      <Section title="Деньги" icon="finance" className="adm-first-narrow" action={<ActionLink href="/admin/billing" size="sm" variant="ghost">Оплаты</ActionLink>}>
        <dl className="money-head"><dt>Регулярный доход в месяц</dt><dd className="money-big">{money(m.mrr_sum)}</dd></dl>
        <p className="money-line"><span>Получено за месяц <b>{money(m.income_sum)}</b></span><span>Просрочено за один период <b>{money(m.overdue_period_sum)}</b> · кабинетов {m.overdue}</span></p>
        {m.unpriced>0 && <p className="small muted">Без назначенной цены в расчётах · {m.unpriced}</p>}
        <div className="adm-wide-only"><IncomeChart months={billing.monthly.slice(-6)}/></div>
      </Section>
      <Section title="Замолчали" icon="warn" count={data.risk.length} description="Последняя активность была семь дней назад или раньше">
        <ul className="list">{data.risk.slice(0,3).map(c=><ListRow key={c.cabinet_id} href={cabinetUrl(c.cabinet_id)} title={cabinetName(c)} sub={day(c.last_active)}/>)}</ul>
        {data.risk.length>3 && <ActionLink href="/admin/cabinets?set=silent" variant="ghost">Все под риском</ActionLink>}
        {!data.risk.length && <p className="small muted">Таких кабинетов сейчас нет.</p>}
      </Section>
    </div>
    <KpiStrip label="Сервис сейчас" items={[
      {label:"Кабинеты",value:m.cabinets,note:"Новых за месяц · "+m.new_month,href:"/admin/cabinets"},
      {label:"Активны за 7 дней",value:m.active_7d},{label:"Активны за 30 дней",value:m.active_30d},
      {label:"На Pro",value:m.pro,href:"/admin/cabinets?set=pro"},{label:"На базовой",value:m.basic,href:"/admin/cabinets?set=basic"},
    ]}/>
    <div className="adm-cols adm-cols-even"><Section title="Рост" icon="line"><GrowthChart weeks={data.weekly}/></Section>
      <Section title="Активация" icon="plan"><Activation f={data.funnel}/></Section></div>
  </Frame>;
}
