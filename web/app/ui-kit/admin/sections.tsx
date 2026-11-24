import { ActionLink, Button, Field, PageHeader, Section, Tag } from "../../../components/ui";
import { ActionItem, ActionList } from "../../../components/ui/cards";
import { LineChart } from "../../../components/ui/charts";
import { BoardCard, CohortGrid, EventFeed, Funnel, KpiStrip, Shares, StatusBoard, SubStatus } from "../../../components/ui/insight";
import {
  CABINETS, COHORTS, DEBT, EVENTS, FEATURES, FUNNEL, INBOX, INCOME, LEADS, MONTHS, MRR, PRICE, STAGES, TODAY, TRIAL_DAYS,
  cabinet, daysSince, debtors, mln, money, paying, plural, shortDate,
} from "./data";

/* Эскизы остальных разделов панели. Каждый экран — одна задача: продажи — кому написать из лидов;
   оплаты — кто должен и сколько пришло; сообщения — на что ответить; продукт — что развивать; система — что включено. */

const sk = (key: string) => `/ui-kit/admin/${key}`;

export function SalesSketch() {
  const open = LEADS.filter(lead => lead.stage !== "paid" && lead.stage !== "lost");
  const columns = STAGES.map(stage => ({
    key: stage.key, label: stage.label,
    items: LEADS.filter(lead => lead.stage === stage.key).map(lead => <BoardCard key={lead.id} title={lead.name}
      sub={<>{lead.source} · <span className="nb">{lead.contact}</span>{lead.note ? <><br />{lead.note}</> : null}</>}
      next={`${lead.next}${lead.due === TODAY ? " · сегодня" : ` · ${shortDate(lead.due)}`}`}
      due={lead.due === TODAY && stage.key !== "paid" ? "today" : undefined} href={sk("sales")} />),
  }));
  return <div className="page">
    <PageHeader title="Продажи" subtitle={`${open.length} лидов в работе · ${LEADS.filter(lead => lead.due === TODAY).length} ждут ответа сегодня`}
      actions={<><Button icon="link">Приглашение</Button><Button variant="primary" icon="plus">Новый лид</Button></>}>
      <nav className="seg" aria-label="Вид"><a href="#" aria-current="page">Доска</a><a href="#">Таблица</a><a href="#">Приглашения</a></nav>
    </PageHeader>
    <StatusBoard label="Лиды по статусам" columns={columns} />
    <div className="adm-cols adm-cols-even">
      <Section title="Итоги за полгода" icon="bars">
        <KpiStrip label="Итоги продаж" items={[
          { label: "Лидов", value: 58 },
          { label: "Дошли до оплаты", value: "41", unit: "%", note: "24 из 58" },
          { label: "Платят из рекомендаций", value: "63", unit: "%", note: "лучший источник" },
        ]} />
        <Shares label="Откуда приходят платящие" rows={[
          { key: "ref", label: "Рекомендация", value: 38 },
          { key: "ig", label: "Instagram", value: 33 },
          { key: "video", label: "Ролик", value: 21 },
          { key: "tg", label: "Telegram", value: 8 },
        ]} />
      </Section>
      <Section title="Регистрация" icon="lock" description="Кто может создать кабинет">
        <nav className="seg" aria-label="Регистрация"><button type="button">Открыта всем</button><button type="button" aria-pressed="true">Только по приглашению</button></nav>
        <ul className="list">
          {[["Нигора · рекомендации", "Pro, пробный 30 дней", 4], ["Ролик «Закрыть приём»", "Базовая, пробный 14 дней", 7], ["Instagram · ноябрь", "Pro, пробный 14 дней", 2]].map(([name, terms, used]) =>
            <li key={name as string} className="lrow">
              <span className="lrow-main"><span className="lrow-title">{name}</span><span className="lrow-sub">{terms} · пришли {used}</span></span>
              <span className="lrow-end"><Button size="sm" variant="ghost" icon="copy">Ссылка</Button></span>
            </li>)}
        </ul>
      </Section>
    </div>
  </div>;
}

export function BillingSketch() {
  const renew = CABINETS.filter(item => item.state === "active" && item.paidUntil && daysSince(item.paidUntil) >= -7);
  return <div className="page">
    <PageHeader title="Оплаты и тарифы" subtitle="Оплаты вносятся вручную · запись не правится, ошибка исправляется обратной записью"
      actions={<Button variant="primary" icon="plus">Внести оплату</Button>} />
    <KpiStrip label="Деньги сервиса" items={[
      { label: "Регулярный доход в месяц", value: money(MRR), unit: "сум", note: `${paying.length - debtors.length} оплаченных кабинетов` },
      { label: "Получено в ноябре", value: mln(INCOME.at(-1)!), unit: "млн сум", note: "+9,7 % к октябрю", tone: "good" },
      { label: "Долги", value: mln(DEBT), unit: "млн сум", note: `${debtors.length} ${plural(debtors.length, "кабинет", "кабинета", "кабинетов")}`, tone: "bad" },
      { label: "Продлить на неделе", value: renew.length, note: `≈ ${mln(renew.reduce((t, c) => t + PRICE[c.tier], 0))} млн сум` },
    ]} />
    <div className="adm-cols">
      <Section title="Ждут оплаты" icon="debt" count={debtors.length + renew.length} description="Сначала просрочка, потом те, кому продлевать на этой неделе" flush>
        <div style={{ padding: "0 18px 4px" }}><ActionList label="Ждут оплаты">
          {debtors.map(item => <ActionItem key={item.id} icon="debt" tone="bad" title={item.name}
            reason={<><SubStatus state="overdue" until={`${daysSince(item.paidUntil!)} ${plural(daysSince(item.paidUntil!), "день", "дня", "дней")}`} /> · {item.owner}</>}
            amount={PRICE[item.tier]} amountLabel={item.tier === "pro" ? "Pro, месяц" : "Базовая, месяц"} action={<Button size="sm">Внести</Button>} />)}
          {renew.slice(0, 4).map(item => <ActionItem key={item.id} icon="clock" tone="neutral" title={item.name}
            reason={<>Оплачено до {shortDate(item.paidUntil!)} · {item.owner}</>}
            amount={PRICE[item.tier]} amountLabel={item.tier === "pro" ? "Pro, месяц" : "Базовая, месяц"} action={<Button size="sm" variant="ghost" icon="send">Напомнить</Button>} />)}
        </ActionList></div>
      </Section>
      <div className="stack">
        <Section title="Тарифы" icon="tag" description="Цены вымышленные — ждут решения владельца">
          <ul className="list">
            {(["basic", "pro"] as const).map(tier => <li key={tier} className="lrow">
              <span className="lrow-main"><span className="lrow-title">{tier === "pro" ? "Pro" : "Базовая"}</span><span className="lrow-sub">{money(PRICE[tier])} сум в месяц · пробный {TRIAL_DAYS} дней</span></span>
              <span className="lrow-end"><Button size="sm" variant="ghost" icon="edit">Изменить</Button></span>
            </li>)}
          </ul>
          <button type="button" className="switch-row" role="switch" aria-checked="false"><span className="switch-text"><b>Переводить на базовую после срока</b><small>Выключено: панель только напоминает</small></span><span className="switch"><i /></span></button>
        </Section>
        <Section title="Доход по месяцам" icon="line">
          <LineChart labels={MONTHS} height={180} partialLast caption="Получено по месяцам, ноябрь идёт"
            series={[{ label: "Получено", color: "var(--s1)", area: true, values: INCOME }]} />
        </Section>
      </div>
    </div>
    <Section title="Последние оплаты" icon="cash" flush>
      <ul className="list" style={{ paddingInline: 18 }}>
        {[["24.11", "cab-02", "Payme", 290_000], ["23.11", "cab-14", "Перевод", 290_000], ["22.11", "cab-11", "Наличные", 149_000], ["21.11", "cab-19", "Click", 290_000], ["21.11", "cab-19", "Исправление: двойная запись", -290_000]].map(([date, id, how, amount], index) =>
          <li key={index} className="lrow">
            <span className="lrow-main"><span className="lrow-title">{cabinet(id as string).name}</span><span className="lrow-sub">{date} · {how}</span></span>
            <span className="lrow-end num" style={{ fontWeight: 700, color: (amount as number) < 0 ? "var(--bad)" : undefined }}>{(amount as number) < 0 ? "−" : ""}{money(Math.abs(amount as number))} сум</span>
          </li>)}
      </ul>
    </Section>
  </div>;
}

export function InboxSketch() {
  const label = { new: "Новое", work: "В работе", done: "Решено" } as const;
  const tone = { new: "accent", work: "warn", done: "good" } as const;
  return <div className="page">
    <PageHeader title="Сообщения" subtitle={`${INBOX.filter(m => m.state === "new").length} новых из «Написать разработчику»`}
      actions={<Button variant="primary" icon="plus">Новость</Button>}>
      <nav className="seg" aria-label="Вид"><a href="#" aria-current="page">Входящие</a><a href="#">Что нового</a><a href="#">Объявление</a></nav>
    </PageHeader>
    <div className="adm-cols">
      <Section title="Входящие" icon="send" count={INBOX.length} flush>
        <ul className="list" style={{ paddingInline: 18 }}>
          {INBOX.map(item => { const c = cabinet(item.cabinetId); return <li key={item.id} className="lrow" style={{ alignItems: "flex-start", paddingBlock: 14 }}>
            <span className="lrow-main" style={{ gap: 4 }}>
              <span className="row row-center" style={{ gap: 8 }}><span className="lrow-title">{c.name}</span><Tag tone={tone[item.state]}>{label[item.state]}</Tag></span>
              <span style={{ fontSize: "var(--t-body)", color: "var(--ink)", textWrap: "pretty" }}>{item.text}</span>
              <span className="lrow-sub">{c.owner} · {item.when}</span>
            </span>
          </li>; })}
        </ul>
      </Section>
      <div className="stack">
        <Section title="Что нового" icon="sparkle" description="Видят все кабинеты на «Сегодня»">
          <Field label="Заголовок"><input defaultValue="Дробный расход препаратов" /></Field>
          <Field label="Текст"><textarea defaultValue="Теперь можно списать 0,3 шприца: остаток партии считается точно." /></Field>
          <div className="row"><Button size="sm">Сохранить черновик</Button><Button size="sm" variant="good">Опубликовать</Button></div>
          <ul className="list">
            <li className="lrow"><span className="lrow-main"><span className="lrow-title">«Закрыть день»</span><span className="lrow-sub">Опубликовано 22 ноября · прочитали 26 кабинетов</span></span></li>
            <li className="lrow"><span className="lrow-main"><span className="lrow-title">Неделя и месяц на «Сегодня»</span><span className="lrow-sub">Опубликовано 15 ноября · прочитали 31 кабинет</span></span></li>
          </ul>
        </Section>
      </div>
    </div>
  </div>;
}

export function ProductSketch() {
  const basic = paying.filter(c => c.tier === "basic").length;
  return <div className="page">
    <PageHeader title="Продукт" subtitle="Что развивать: кто чем пользуется и кто остаётся" />
    <KpiStrip label="Платформа" items={[
      { label: "Приёмов закрыто", value: "6 482", note: "за всё время" },
      { label: "Фото хранится", value: "4 917", note: "7,6 ГБ" },
      { label: "Из базовой в Pro", value: 6, note: `за полгода · ${basic} на базовой` },
      { label: "Возвращаются на 2-й неделе", value: Math.round(FUNNEL.at(-1)!.value / FUNNEL[0].value * 100), unit: "%" },
    ]} />
    <div className="adm-cols adm-cols-even">
      <Section title="Функции за 30 дней" icon="bars" description="Доля кабинетов, которые пользуются функцией">
        <Shares label="Использование функций" rows={FEATURES.map(f => ({ key: f.label, value: f.value,
          label: <>{f.label}{f.tier === "pro" && <Tag tone="accent">Pro</Tag>}</> }))} />
      </Section>
      <Section title="Активация" icon="plan" description="Из всех, кто зарегистрировался за полгода">
        <Funnel steps={FUNNEL} label="Воронка активации" />
      </Section>
    </div>
    <Section title="Удержание по месяцам регистрации" icon="heat" description="Доля кабинетов, которые работали на неделе после регистрации, %">
      <CohortGrid label="Когорты удержания" columns={8} rows={COHORTS} />
    </Section>
  </div>;
}

export function SystemSketch() {
  const flags = [
    { name: "Закрыть день", tier: "Pro", on: true, note: "для всех" },
    { name: "Советник и Пульс", tier: "Pro", on: false, note: "выключено: экран ниже 8" },
    { name: "Неделя и месяц", tier: "Pro", on: true, note: "для всех" },
    { name: "Дробный расход", tier: "Базовая", on: true, note: "для всех · выключено у 1 кабинета" },
    { name: "Анкета здоровья", tier: "Базовая", on: true, note: "для всех" },
  ];
  return <div className="page">
    <PageHeader title="Система" subtitle="Что включено, сколько места, последние ошибки" />
    <KpiStrip label="Система" items={[
      { label: "База", value: "412", unit: "МБ" },
      { label: "Хранилище фото", value: "7,6", unit: "ГБ", note: "из 50 ГБ" },
      { label: "Сессий сейчас", value: 9 },
      { label: "Ошибки за сутки", value: 2, tone: "warn", note: "обе — загрузка фото" },
    ]} />
    <div className="adm-cols">
      <Section title="Функции" icon="settings" description="Включить для всех или выключить для одного кабинета">
        <div className="stack-sm">{flags.map(flag => <button key={flag.name} type="button" className="switch-row" role="switch" aria-checked={flag.on}>
          <span className="switch-text"><b>{flag.name} · {flag.tier}</b><small>{flag.note}</small></span><span className="switch"><i /></span>
        </button>)}</div>
      </Section>
      <div className="stack">
        <Section title="Режимы" icon="lock">
          <button type="button" className="switch-row" role="switch" aria-checked="true"><span className="switch-text"><b>Версию меняет сам косметолог</b><small>Включено на время теста</small></span><span className="switch"><i /></span></button>
        </Section>
        <Section title="Последние ошибки" icon="warn" count={2}>
          <EventFeed label="Ошибки" items={[
            { when: "сегодня, 09:44", icon: "image", tone: "bad", text: "Фото не загрузилось: файл 14 МБ больше предела · Skin Lab" },
            { when: "вчера, 22:10", icon: "image", tone: "bad", text: "Хранилище ответило с задержкой 8 с · повтор прошёл" },
          ]} />
        </Section>
      </div>
    </div>
  </div>;
}

export function LogSketch() {
  return <div className="page">
    <PageHeader title="Журнал" subtitle="Все действия в панели. Записи не правятся и не удаляются" />
    <Section title="Ноябрь" icon="table">
      <EventFeed label="Журнал действий" items={EVENTS.map(e => ({ ...e, text: <>{e.text} <span className="muted">· Сардор</span></> }))} />
    </Section>
    <p className="small muted"><ActionLink href={sk("system")} size="sm" variant="ghost">Вход и пароль</ActionLink></p>
  </div>;
}
