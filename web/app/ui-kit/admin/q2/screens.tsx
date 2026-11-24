import { ActionLink, Button, Disclosure, Field, PageHeader, Section, Tag } from "../../../../components/ui";
import { LineChart } from "../../../../components/ui/charts";
import { Diff, EventFeed, Funnel, Goal, Health, KpiStrip, Meter, Reasons, Shares, Steps, SubStatus, Template } from "../../../../components/ui/insight";
import { CABINETS, FUNNEL, MONTHS, MRR, PRICE, cabinet, dateText, daysSince, mln, money, paying, plural, shortDate } from "../data";
import { BREAK_EVEN, CHURN, EXPENSES, FORECAST, IDEAS, LEAD, LIMITS, LOG, LOST_REASONS, PROFIT, TEMPLATES, TOPICS, TOUCHES, reasons } from "./data";

/* Очередь 2 · карточка кабинета, карточка лида, счёт, деньги сервиса, «Продукт», «Система», «Журнал».
   Правило каждого экрана — одна главная кнопка (акцент), остальное тихое. Данных клиенток нет: только счётчики. */

const tg = (label = "Telegram") => <Button size="sm" icon="send">{label}</Button>;
const wa = <Button size="sm" variant="ghost" icon="phone">WhatsApp</Button>;
const copy = <Button size="sm" variant="ghost" icon="copy">Скопировать</Button>;

/* ---------- карточка кабинета ---------- */
export function CabinetQ2Sketch() {
  const c = cabinet("cab-05");
  const late = daysSince(c.paidUntil!);
  const first = c.owner.split(" ")[0];
  return <div className="page">
    <PageHeader title={c.name} back="/ui-kit/admin/q2-cabinets" backLabel="К кабинетам"
      subtitle={<>{c.owner} · {c.city} · {c.phone} · с нами с {dateText(c.registered)}</>}
      actions={<><Button icon="send">Написать</Button><Button variant="primary" icon="plus">Внести оплату</Button></>}>
      <div className="row row-center"><SubStatus state={c.state} until={`с ${shortDate(c.paidUntil!)}, ${late} ${plural(late, "день", "дня", "дней")}`} /><Tag>Pro · {money(PRICE.pro)} сум в месяц</Tag><Health value={c.health} /></div>
    </PageHeader>

    <div className="adm-cols">
      <div className="stack">
        <KpiStrip label="Использование" items={[
          { label: "Приёмы за 30 дней", value: c.visits30, note: "было 41 в октябре", tone: "bad" },
          { label: "Клиентки", value: c.clients, note: "+4 за месяц" },
          { label: "Фото", value: c.photos },
          { label: "Последний вход", value: daysSince(c.lastActive) === 0 ? "сегодня" : `${daysSince(c.lastActive)} дн.`, note: daysSince(c.lastActive) ? "назад" : undefined },
        ]} />
        <Section title="Что написать" icon="send" description="Текст под ситуацию кабинета, имя уже подставлено">
          <Template title="Напоминание об оплате" reason={`просрочено ${late} дн.`} text={TEMPLATES.pay(first, PRICE.pro)} actions={<>{tg()}{wa}{copy}</>} />
          <Disclosure quiet summary="Другие тексты · 5">
            <Template title="Давно не заходили" text={TEMPLATES.silent(first)} actions={<>{tg("В Telegram")}{copy}</>} />
          </Disclosure>
        </Section>
        <Section title="Касания" icon="clock" count={TOUCHES.length} description="Всё, что было между вами: письма, звонки, оплаты"
          action={<Button size="sm" variant="ghost" icon="plus">Записать звонок</Button>}>
          <EventFeed label="Касания с кабинетом" items={TOUCHES} />
        </Section>
      </div>

      <div className="stack adm-first-narrow">
        <Section title="Здоровье" icon="warn">
          <Reasons label="Почему так" items={reasons(c)} />
        </Section>
        <Section title="Подписка" icon="card">
          <dl className="facts">
            <div><dt>Версия</dt><dd>Pro</dd></div>
            <div><dt>Оплачено до</dt><dd>{dateText(c.paidUntil!)}</dd></div>
            <div><dt>Долг</dt><dd>{money(PRICE.pro)} сум</dd></div>
            <div><dt>Источник</dt><dd>{c.source}</dd></div>
          </dl>
          <div className="row"><Button size="sm" icon="refresh">Продлить на 7 дней</Button><ActionLink href="/ui-kit/admin/q2-invoice" size="sm" variant="ghost" icon="download">Счёт</ActionLink></div>
        </Section>
        <Section title="Следующий шаг" icon="edit">
          <div className="row"><Field label="Что сделать"><input defaultValue="Позвонить про оплату" /></Field><Field label="Когда"><input type="date" defaultValue="2026-11-25" /></Field></div>
          <Field label="Заметка"><textarea defaultValue="Работает одна, приёмы в основном по субботам." /></Field>
          <div className="row"><Button size="sm">Сохранить</Button></div>
        </Section>
      </div>
    </div>
  </div>;
}

/* ---------- карточка лида ---------- */
export function LeadSketch() {
  return <div className="page">
    <PageHeader title={LEAD.name} back="/ui-kit/admin/sales" backLabel="К продажам"
      subtitle={<>{LEAD.studio} · {LEAD.source} · {LEAD.contact}</>}
      actions={<><Button>Отказ…</Button><Button variant="primary" icon="link">Выдать пробный</Button></>}>
      <div className="row row-center"><Tag tone="accent" icon="clock">Показ завтра в 15:00</Tag></div>
    </PageHeader>
    <div className="adm-cols">
      <div className="stack">
        <Section title="Что написать" icon="send">
          <Template title="Напоминание о показе" reason="за час до встречи" text={`Дилором, здравствуйте! Напоминаю: сегодня в 15:00 покажу Glow Data по видео, займёт 15 минут. Ссылка придёт сюда.`} actions={<>{tg()}{wa}{copy}</>} />
        </Section>
        <Section title="История" icon="clock" count={LEAD.feed.length} action={<Button size="sm" variant="ghost" icon="plus">Записать</Button>}>
          <EventFeed label="История лида" items={LEAD.feed} />
        </Section>
      </div>
      <div className="stack adm-first-narrow">
        <Section title="Этап" icon="tag">
          <Steps label="Этапы лида" items={[
            { label: "Новый", date: "21.11" }, { label: "Показ", date: "23.11" }, { label: "Пробный", date: null }, { label: "Оплатил", date: null },
          ]} />
        </Section>
        <Section title="Следующий шаг" icon="edit">
          <div className="row"><Field label="Что сделать"><input defaultValue={LEAD.next} /></Field><Field label="Когда"><input type="datetime-local" defaultValue="2026-11-25T15:00" /></Field></div>
          <div className="row"><Button size="sm">Сохранить</Button></div>
        </Section>
        <Section title="Контакты" icon="phone">
          <dl className="facts"><div><dt>Instagram</dt><dd>{LEAD.contact}</dd></div><div><dt>Телефон</dt><dd>{LEAD.phone}</dd></div></dl>
        </Section>
        <Disclosure quiet summary="Если откажется — причина">
          <Field label="Причина отказа"><select defaultValue="">{["", ...LOST_REASONS].map(reason => <option key={reason} value={reason}>{reason || "Выберите"}</option>)}</select></Field>
        </Disclosure>
      </div>
    </div>
  </div>;
}

/* ---------- счёт на оплату ---------- */
export function InvoiceSketch() {
  const c = cabinet("cab-05");
  return <div className="page">
    <PageHeader title="Счёт № 2026-118" back="/ui-kit/admin/q2-cabinet" backLabel="К кабинету" subtitle={`${c.name} · выставлен 24 ноября`}
      actions={<><Button icon="send">Отправить в Telegram</Button><Button variant="primary" icon="download">Печать или PDF</Button></>} />
    <article className="invoice">
      <header className="invoice-head"><div><h2>Счёт на оплату № 2026-118</h2><p className="small muted">от 24 ноября 2026 · оплатить до 1 декабря</p></div><b>Glow Data</b></header>
      <div className="invoice-parties">
        <div><h3>Исполнитель</h3><p>ИП «Glow Data»<br />Ташкент, ул. Примерная, 1<br />Р/с 0000 0000 0000 0000 0000 · МФО 00000<br />ИНН 000 000 000</p></div>
        <div><h3>Плательщик</h3><p>{c.owner}<br />{c.name}, {c.city}<br />{c.phone}</p></div>
      </div>
      <table>
        <thead><tr><th scope="col">Что</th><th scope="col">Срок</th><th scope="col">Сумма, сум</th></tr></thead>
        <tbody><tr><td>Glow Data Pro, месяц</td><td>19.11 — 18.12.2026</td><td>{money(PRICE.pro)}</td></tr></tbody>
        <tfoot><tr><td colSpan={2}>Итого к оплате</td><td>{money(PRICE.pro)}</td></tr></tfoot>
      </table>
      <p className="invoice-foot">Реквизиты — из «Настроек сервиса». Без НДС. Назначение платежа: «Подписка Glow Data, счёт 2026-118».</p>
    </article>
  </div>;
}

/* ---------- деньги сервиса ---------- */
export function MoneySketch() {
  const income = 6_472_000, spent = EXPENSES.at(-1)!;
  return <div className="page">
    <PageHeader title="Деньги сервиса" subtitle="Ноябрь ещё идёт · все суммы в сумах"
      actions={<><Button icon="plus">Расход</Button><Button variant="primary" icon="plus">Внести оплату</Button></>} />
    <KpiStrip label="Деньги за ноябрь" items={[
      { label: "Прибыль", value: mln(income - spent), unit: "млн", note: "доход минус расходы", tone: "good" },
      { label: "Получено", value: mln(income), unit: "млн" },
      { label: "Расходы", value: mln(spent), unit: "млн", note: "хостинг и реклама" },
      { label: "Отток", value: `${CHURN.rate} %`, note: `ушли ${CHURN.month} · живут ~${CHURN.life} мес.` },
    ]} />
    <div className="adm-cols">
      <div className="stack">
        <Section title="Доход, расходы и прибыль" icon="line" description="По месяцам; ноябрь ещё идёт">
          <LineChart labels={MONTHS.map(month => month.slice(0, 3))} unit="млн сум" height={220} partialLast caption="Доход, расходы и прибыль по месяцам"
            series={[
              { label: "Прибыль", color: "var(--s1)", area: true, values: PROFIT },
              { label: "Расходы", color: "var(--s3)", values: EXPENSES },
            ]} />
        </Section>
        <Section title="Прогноз регулярного дохода" icon="line" description={`Сейчас ${money(MRR)} сум в месяц. Если рост и отток останутся как в последние 3 месяца`}>
          <ul className="list">{["Декабрь", "Январь", "Февраль"].map((month, index) => <li key={month} className="lrow">
            <span className="lrow-main"><span className="lrow-title">{month}</span></span>
            <span className="lrow-end"><b>{mln(FORECAST[index])} млн</b></span>
          </li>)}</ul>
        </Section>
      </div>
      <div className="stack">
        <Section title="Окупаемость" icon="check" description="Сколько платящих кабинетов покрывают расходы месяца">
          <dl className="facts">
            <div><dt>Нужно для окупаемости</dt><dd>{BREAK_EVEN} на Базовой</dd></div>
            <div><dt>Платят сейчас</dt><dd>{paying.length}</dd></div>
            <div><dt>Запас</dt><dd>{paying.length - BREAK_EVEN} {plural(paying.length - BREAK_EVEN, "кабинет", "кабинета", "кабинетов")}</dd></div>
          </dl>
        </Section>
        <Section title="Тарифы и скидки" icon="tag" action={<Button size="sm" variant="ghost" icon="edit">Изменить</Button>}>
          <dl className="facts">
            <div><dt>Базовая</dt><dd>{money(PRICE.basic)} в месяц</dd></div>
            <div><dt>Pro</dt><dd>{money(PRICE.pro)} в месяц</dd></div>
            <div><dt>Pro на год</dt><dd>{money(PRICE.pro * 10)} · 2 месяца в подарок</dd></div>
            <div><dt>Промокод</dt><dd>GLOW10 · −10 % · 4 раза</dd></div>
          </dl>
        </Section>
      </div>
    </div>
  </div>;
}

/* ---------- продукт ---------- */
export function ProductQ2Sketch() {
  const users = [
    { name: "Кабинет на Юнусабаде", f: [61, 58, 40, 22] }, { name: "Skin Lab", f: [54, 50, 31, 0] },
    { name: "Эстетика на Чиланзаре", f: [49, 44, 0, 12] }, { name: "Кабинет у метро Ойбек", f: [42, 30, 18, 0] },
    { name: "Glow Point", f: [37, 35, 0, 0] },
  ];
  const head = ["Закрытие", "Фото", "Партии", "План"];
  return <div className="page">
    <PageHeader title="Продукт" subtitle="Чем пользуются, о чём просят, что делаем дальше" />
    <div className="adm-cols">
      <Section title="Кто чем пользуется" icon="table" description="Приёмы за 30 дней, где была функция. Данных клиенток здесь нет">
        <div className="dt-frame"><div className="dt-table" style={{ display: "block" }}><table aria-label="Функции по кабинетам">
          <thead><tr><th scope="col">Кабинет</th>{head.map(label => <th key={label} scope="col" data-num="">{label}</th>)}</tr></thead>
          <tbody>{users.map(row => <tr key={row.name}><td>{row.name}</td>{row.f.map((value, index) => <td key={index} data-num="" className={value ? undefined : "muted"}>{value || "—"}</td>)}</tr>)}</tbody>
        </table></div></div>
        <div className="row"><Button size="sm" variant="ghost">Все {CABINETS.length} кабинетов</Button></div>
      </Section>
      <div className="stack adm-first-narrow">
        <Section title="О чём просят" icon="send" description="Метки на сообщениях за 30 дней">
          <ul className="list">{TOPICS.map(topic => <li key={topic.key} className="lrow">
            <span className="lrow-main"><span className="lrow-title">{topic.label}</span></span>
            <span className="lrow-end"><b>{topic.value}</b>&nbsp;{plural(topic.value, "раз", "раза", "раз")}</span>
          </li>)}</ul>
        </Section>
        <Section title="Идеи" icon="sparkle" count={IDEAS.length} action={<Button size="sm" variant="ghost" icon="plus">Идея</Button>}>
          <ul className="list">{IDEAS.map(idea => <li key={idea.title} className="lrow">
            <span className="lrow-main"><span className="lrow-title">{idea.title}</span><span className="lrow-sub">просили {idea.asked} {plural(idea.asked, "раз", "раза", "раз")}</span></span>
            <span className="lrow-end"><Tag tone={idea.state === "Делаем" ? "accent" : "neutral"}>{idea.state}</Tag></span>
          </li>)}</ul>
        </Section>
      </div>
    </div>
    <div className="adm-cols adm-cols-even">
      <Section title="Доля приёмов с функцией" icon="bars">
        <Shares label="Функции" rows={[
          { key: "close", label: "Закрытие приёма", value: 100 }, { key: "photo", label: "Фото до и после", value: 71 },
          { key: "batch", label: "Партии", value: 38 }, { key: "plan", label: "План процедур", value: 14 },
        ]} />
      </Section>
      <Section title="Активация" icon="plan"><Funnel steps={FUNNEL} label="Воронка активации" /></Section>
    </div>
  </div>;
}

/* ---------- система ---------- */
export function SystemQ2Sketch() {
  return <div className="page">
    <PageHeader title="Система" subtitle="Всё живо · опубликовано 23 ноября в 21:40, версия 0.9.3" actions={<Button icon="refresh">Проверить сейчас</Button>} />
    <div className="adm-cols">
      <Section title="Лимиты бесплатных тарифов" icon="bars" description="Что кончится первым — и когда">
        <div className="goals">{LIMITS.map(limit => <Meter key={limit.label} {...limit} />)}</div>
      </Section>
      <div className="stack">
        <Section title="Проверка" icon="check">
          <EventFeed label="Проверка сервиса" items={[
            { when: "только что · 120 мс", icon: "check", tone: "good", text: "База данных отвечает" },
            { when: "только что · 210 мс", icon: "check", tone: "good", text: "Хранилище фото отвечает" },
            { when: "сегодня в 03:00", icon: "download", tone: "good", text: "Резервная копия базы сделана" },
            { when: "за сутки", icon: "warn", tone: "bad", text: "2 ошибки при загрузке фото — открыть" },
          ]} />
        </Section>
        <Section title="Вход в панель" icon="lock">
          <dl className="facts"><div><dt>Второй шаг входа</dt><dd>Код из приложения · включён</dd></div><div><dt>Активные сессии</dt><dd>2 · ноутбук и телефон</dd></div></dl>
          <div className="row"><Button size="sm" variant="ghost" icon="logout">Выйти везде</Button><Button size="sm" variant="ghost" icon="download">Выгрузить журнал</Button></div>
        </Section>
      </div>
    </div>
  </div>;
}

/* ---------- журнал ---------- */
export function LogQ2Sketch() {
  const areas = ["Все разделы", "Оплаты", "Кабинеты", "Продажи", "Тарифы", "Доступ"];
  return <div className="page">
    <PageHeader title="Журнал" subtitle="Что менялось в сервисе и кто это сделал. Служебные записи скрыты"
      actions={<Button variant="ghost" icon="download">Выгрузить</Button>} />
    <div className="row" role="group" aria-label="Фильтры журнала">
      <Field label="Раздел"><select defaultValue="Все разделы">{areas.map(area => <option key={area}>{area}</option>)}</select></Field>
      <Field label="С"><input type="date" defaultValue="2026-11-17" /></Field>
      <Field label="По"><input type="date" defaultValue="2026-11-24" /></Field>
    </div>
    <Section title="Неделя 17–24 ноября" icon="table" count={LOG.length} flush>
      <ul className="list log-list">{LOG.map(entry => <li key={entry.id}>
        <div className="lrow">
          <span className="lrow-main"><span className="lrow-title">{entry.text}</span><span className="lrow-sub">{entry.when} · {entry.area} · {entry.who}</span></span>
        </div>
        <Disclosure quiet summary="Было → стало"><Diff label={`Изменения: ${entry.text}`} rows={entry.diff} /></Disclosure>
      </li>)}</ul>
    </Section>
  </div>;
}
