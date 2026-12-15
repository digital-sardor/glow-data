import Link from "next/link";
import { Icon } from "../../components/ui";
import { addDays, day, money, type Cabinet, type Billing } from "./model";
import { monthlyRate, ownerGroups, ownerEconomy, renewalWindows } from "./owner-metrics";
import styles from "./owner-insights.module.css";

const directory = (key: keyof ReturnType<typeof ownerGroups>) => "/admin/cabinets?set="+key;
export function OwnerPriorities({rows,date}:{rows:Cabinet[];date:string}) {
  const groups=ownerGroups(date);
  const quiet=rows.filter(groups.quietPaid.test);
  const rate=Math.round(quiet.reduce((n,c)=>n+monthlyRate(c),0));
  const signals=[
    {key:"stopped", title:"Помочь с первым приёмом", count:rows.filter(groups.stopped.test).length,
      detail:"Регистрация 3–29 дней назад, приёмов пока нет"},
    {key:"quietPaid", title:"Связаться с платящими", count:quiet.length,
      detail:"Нет активности за 7 дней · "+money(rate)+" в месяц"},
    {key:"renewal", title:"Обсудить продление", count:rows.filter(groups.renewal.test).length,
      detail:"Подписки и пробный доступ до "+day(addDays(date,6),true)+" включительно"},
    {key:"withoutPrice", title:"Уточнить цену", count:rows.filter(groups.withoutPrice.test).length,
      detail:"Цена не учтена в доходе или просрочке"},
    {key:"blocked", title:"Проверить блокировки", count:rows.filter(groups.blocked.test).length,
      detail:"Доступ в кабинет закрыт"},
  ] as const;
  const shown=signals.filter(s=>s.count>0);
  if(!shown.length)return null;
  return <section className={styles.panel} aria-label="Внимание владельца">
    <div className={styles.head}><h2>Кому нужна помощь</h2><Link prefetch={false} href="/admin/cabinets">Все кабинеты<Icon name="chevron-right"/></Link></div>
    <div className={styles.signals}>
      {shown.map(s=><Link key={s.key} prefetch={false} href={directory(s.key)} data-owner-group={s.key}>
        <span className={styles.count}>{s.count}</span>
        <span><b>{s.title}</b><small>{s.detail}</small></span>
        <Icon name="chevron-right"/>
      </Link>)}
    </div>
  </section>;
}

export function WeekTwo({rows,date}:{rows:Cabinet[];date:string}) {
  const groups=ownerGroups(date);
  const returned=rows.filter(groups.returned.test).length;
  const missed=rows.filter(groups.noReturn.test).length;
  const base=returned+missed;
  return <section className={styles.panel} aria-label="Вторая неделя">
    <div className={styles.head}><h2>Вернулись на второй неделе</h2>
      <strong>{base ? Math.round(returned/base*100)+" %" : "—"}</strong></div>
    <p>Регистрации с {day(addDays(date,-43))} по {day(addDays(date,-14))}. У всех прошли полные 14 дней. Считаем хотя бы одно действие с 7-го по 13-й день после регистрации.</p>
    {base ? <>
      <div className={styles.track} aria-hidden="true"><i style={{width:(100*returned/base)+"%"}} /></div>
      <div className={styles.links}>
        <Link href={directory("returned")} prefetch={false}>Вернулись · {returned} из {base}</Link>
        <Link href={directory("noReturn")} prefetch={false}>Без активности · {missed}</Link>
      </div>
    </> : <p>В этом окне регистраций пока нет.</p>}
  </section>;
}

export function RevenuePlan({billing,date}:{billing:Billing;date:string}) {
  const windows=renewalWindows(billing.subscriptions,date);
  const unknown=billing.subscriptions.filter(c=>c.status==="active" && !c.paid_until).length;
  return <div className={styles.planning}>
    <h3>Продления на 30 дней</h3>
    <p>По дате окончания доступа. Сумма за очередной срок при продлении на тех же условиях, без пробных кабинетов.</p>
    <div className={styles.windows}>{windows.map((w,i)=>
      <Link key={w.from} prefetch={false} href={directory((["renewal","renewalNext","renewalLater"] as const)[i])}>
        <span><b>{day(w.from,true)} – {day(w.to,true)}</b>
          <small>Действующих {w.active} · пробных {w.trials}{w.missing>0 && " · без цены "+w.missing}</small></span>
        <strong>{w.missing && w.missing===w.active ? "Нет цены" : money(w.amount)}</strong>
      </Link>)}</div>
    {unknown>0 && <p>Без даты окончания — {unknown}. В расчёт не входят.</p>}
    <p>Выберите даты, чтобы открыть список кабинетов.</p>
  </div>;
}

export function UnitEconomy({billing,date}:{billing:Billing;date:string}) {
  const {count,average,spend,costPerPaid,needed,categories}=ownerEconomy(billing,date);
  return <div className={styles.planning}>
    <h3>Экономика подписки</h3>
    <p>Сопоставляем месячный доход по действующим подпискам и уже внесённые расходы месяца.</p>
    <ul>
      <li><span>Доход на платящий кабинет</span><strong>{average===null?"—":money(Math.round(average))}</strong></li>
      <li><span>Расходы на платящий кабинет</span><strong>{costPerPaid===null?"—":money(costPerPaid)}</strong></li>
      <li><span>Для покрытия расходов</span><strong>{needed===null?"Нет базы":needed}</strong></li>
    </ul>
    {needed!==null && spend>0 && <p>{count<needed?"Не хватает подписок при текущей средней цене — "+(needed-count):"Запас сверх точки окупаемости — "+(count-needed)}</p>}
    <Link href={directory("paying")} prefetch={false}>Платящие кабинеты · {count}<Icon name="chevron-right"/></Link>
    {spend>0 && <details>
      <summary>Структура расходов</summary>
      {([["hosting","Хостинг"],["ads","Реклама"],["other","Прочее"]] as const).map(([k,label])=>
        <div className={styles.cost} key={k}><div>{label}<b>{money(categories[k])}</b></div>
          <div className={styles.track} aria-hidden="true"><i style={{width:(100*categories[k]/spend)+"%"}}/></div></div>)}
    </details>}
  </div>;
}
