import { ActionLink, Button, Kbd, PageHeader, Section } from "../../../../components/ui";
import { ActionItem, ActionList } from "../../../../components/ui/cards";
import { LineChart } from "../../../../components/ui/charts";
import { Brief, Goal, KpiStrip } from "../../../../components/ui/insight";
import { CABINETS, DEBT, INBOX, INCOME, LEADS, MONTHS, MRR, PRICE, TODAY, daysSince, debtors, mln, money, paying, plural, silentCabinets, trialsEnding } from "../data";
import { DELTA, GOALS, MONTH_PACE } from "./data";

/* Очередь 2 · обзор-пульт. Сверху — сводка одним абзацем и пять главных чисел с динамикой; ниже слева — дела по срочности
   (закрываются на месте: «Готово»), справа — цели месяца со шкалой и доход по месяцам. Один акцент на экран — регулярный доход. */

const q2 = (key: string) => `/ui-kit/admin/${key}`;

export function OverviewPultSketch() {
  const active7 = CABINETS.filter(item => daysSince(item.lastActive) < 7 && item.state !== "blocked").length;
  const new30 = CABINETS.filter(item => daysSince(item.registered) <= 30).length;
  const pro = paying.filter(item => item.tier === "pro").length;
  const fresh = INBOX.filter(item => item.state === "new").length;
  const silent = silentCabinets.filter(item => item.state === "active");
  const need = Math.ceil((GOALS.mrr - MRR) / PRICE.pro);
  const needText = `${need} ${plural(need, "кабинет", "кабинета", "кабинетов")} на Pro`;
  const done = <Button size="sm" variant="ghost" icon="check">Готово</Button>;
  const later = <Button size="sm" variant="ghost">Завтра</Button>;

  return <div className="page">
    <PageHeader title="Обзор" subtitle="Вторник, 24 ноября"
      actions={<><Button variant="ghost" icon="search">Найти <Kbd>⌘K</Kbd></Button><Button icon="plus">Новый лид</Button></>} />

    <Brief when="Сводка на 9:00">
      За ночь зарегистрировались <b>2 кабинета</b>, оплатила <b>Skin Lab</b>. Сегодня важнее всего деньги:
      {" "}<b>{debtors.length} {plural(debtors.length, "кабинет", "кабинета", "кабинетов")} должны {mln(DEBT)} млн сум</b>, у {trialsEnding.length} пробный кончается в ближайшие 3 дня.
      До цели по доходу не хватает {mln(GOALS.mrr - MRR)} млн — это {needText}.
    </Brief>

    <KpiStrip label="Главные числа" items={[
      { label: "Регулярный доход", value: mln(MRR), unit: "млн сум", note: `+${money(DELTA.mrr)} за неделю`, tone: "good", href: q2("q2-money") },
      { label: "Кабинетов", value: CABINETS.length, note: `+${DELTA.cabinets} за неделю`, tone: "good", href: q2("q2-cabinets") },
      { label: "Работали за 7 дней", value: active7, note: `${Math.round(active7 / CABINETS.length * 100)} % · +${DELTA.active7}`, href: q2("q2-cabinets") },
      { label: "Новые за 30 дней", value: new30, note: `было 6 месяцем раньше`, href: q2("q2-cabinets") },
      { label: "На Pro", value: pro, note: `из ${paying.length} платящих`, href: q2("q2-money") },
    ]} />

    <div className="adm-cols">
      <Section className="adm-span-rows" title="Дела" icon="plan" count={debtors.length + trialsEnding.length + 2} description="Сначала срочное. «Готово» убирает дело из списка" flush>
        <div style={{ padding: "0 18px 12px" }}>
          <p className="todo-when">Сегодня</p>
          <ActionList label="Дела на сегодня">
            {debtors.slice(0, 2).map(item => <ActionItem key={item.id} icon="debt" tone="bad" title={item.name}
              reason={<>{item.owner} · просрочено {daysSince(item.paidUntil!)} {plural(daysSince(item.paidUntil!), "день", "дня", "дней")}</>}
              amount={PRICE[item.tier]} amountLabel="долг" action={<ActionLink href={q2("q2-cabinet")} size="sm" icon="send">Напомнить</ActionLink>} secondary={done} />)}
            {LEADS.filter(lead => lead.due === TODAY && lead.stage !== "trial").slice(0, 1).map(lead => <ActionItem key={lead.id} icon="tag" tone="neutral" title={lead.name}
              reason={<>Лид · {lead.next}</>} action={<ActionLink href={q2("q2-lead")} size="sm" variant="ghost">К лиду</ActionLink>} secondary={later} />)}
            {fresh > 0 && <ActionItem icon="send" tone="neutral" title={`${fresh} ${plural(fresh, "новое сообщение", "новых сообщения", "новых сообщений")}`}
              reason="Чаще всего — про партии и перенос клиенток" action={<ActionLink href={q2("q2-product")} size="sm" variant="ghost">Ответить</ActionLink>} />}
          </ActionList>
          <p className="todo-when">На неделе</p>
          <ActionList label="Дела на неделе">
            {trialsEnding.slice(0, 2).map(item => <ActionItem key={item.id} icon="clock" tone="neutral" title={item.name}
              reason={<>Пробный кончается {daysSince(item.paidUntil!) === -1 ? "завтра" : `через ${-daysSince(item.paidUntil!)} дн.`} · {item.visits30} {plural(item.visits30, "приём", "приёма", "приёмов")}</>}
              amount={PRICE[item.tier]} amountLabel="в месяц, если продлит" action={<ActionLink href={q2("q2-cabinet")} size="sm" variant="ghost">Написать</ActionLink>} secondary={done} />)}
            {silent.slice(0, 1).map(item => <ActionItem key={item.id} icon="warn" tone="neutral" title={item.name}
              reason={<>Платит, но не заходит {daysSince(item.lastActive)} дн.</>} action={<ActionLink href={q2("q2-cabinet")} size="sm" variant="ghost">Спросить</ActionLink>} secondary={done} />)}
          </ActionList>
        </div>
      </Section>

      <Section title="Цели на ноябрь" icon="check" action={<Button size="sm" variant="ghost" icon="edit">Изменить</Button>}>
        <div className="goals">
          <Goal label="Регулярный доход" value={MRR} target={GOALS.mrr} format={value => mln(value)} unit="млн сум" pace={MONTH_PACE}
            note={`Чтобы успеть к 30 ноября — ещё ${needText}`} />
          <Goal label="Кабинетов" value={CABINETS.length} target={GOALS.cabinets} pace={MONTH_PACE}
            note="Черта на шкале — где нужно быть сегодня" />
        </div>
      </Section>
      <Section title="Получено по месяцам" icon="line" className="adm-wide-only">
        <LineChart labels={MONTHS.map(month => month.slice(0, 3))} unit="млн сум" height={170} partialLast caption="Получено по месяцам, ноябрь ещё идёт"
          series={[{ label: "Получено", color: "var(--s1)", area: true, values: INCOME }]} />
      </Section>
    </div>
  </div>;
}
