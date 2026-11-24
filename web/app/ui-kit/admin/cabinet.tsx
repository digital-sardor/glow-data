import { Button, Field, PageHeader, Section, Tag } from "../../../components/ui";
import { LineChart } from "../../../components/ui/charts";
import { EventFeed, Health, KpiStrip, Shares, Steps, SubStatus } from "../../../components/ui/insight";
import { INBOX, PRICE, cabinet, dateText, daysSince, money, plural, shortDate } from "./data";
import { SketchNote } from "../screens/frame";

/* Эскиз карточки кабинета: сверху — кто это и что с подпиской, одна главная кнопка по ситуации (просрочка → «Внести оплату»).
   Слева — как пользуется, справа — деньги и что делать дальше. Данных клиенток здесь нет и быть не может: только счётчики. */

const WEEKS = ["5.10", "12.10", "19.10", "26.10", "2.11", "9.11", "16.11", "23.11"];
const VISITS = [9, 11, 8, 10, 7, 6, 3, 1];

export function CabinetSketch() {
  const c = cabinet("cab-05");
  const late = daysSince(c.paidUntil!);
  const messages = INBOX.filter(item => item.cabinetId === c.id);
  return <div className="page">
    <PageHeader title={c.name} back="/ui-kit/admin/cabinets" backLabel="К кабинетам"
      subtitle={<>{c.owner} · {c.city} · с нами с {dateText(c.registered)}</>}
      actions={<><Button icon="send">Написать</Button><Button variant="primary" icon="plus">Внести оплату</Button></>}>
      <div className="row row-center"><SubStatus state={c.state} until={`с ${shortDate(c.paidUntil!)}, ${late} ${plural(late, "день", "дня", "дней")}`} /><Tag tone="accent">Pro · {money(PRICE.pro)} сум в месяц</Tag><Health value={c.health} /></div>
    </PageHeader>

    <SketchNote>Владелец сервиса видит только счётчики кабинета. Имён, фото, анкет и сумм отдельных приёмов здесь нет — это закреплено ролью базы.</SketchNote>

    <div className="adm-cols">
      <div className="stack">
        <KpiStrip label="Использование" items={[
          { label: "Клиентки", value: c.clients },
          { label: "Приёмы за 30 дней", value: c.visits30, note: "было 41 в октябре", tone: "bad" },
          { label: "Фото", value: c.photos, note: `${(c.storageMb / 1000).toLocaleString("ru-RU", { maximumFractionDigits: 1 })} ГБ` },
          { label: "Последний вход", value: daysSince(c.lastActive) === 0 ? "сегодня" : `${daysSince(c.lastActive)} дн.`, note: "назад" },
        ]} />
        <Section title="Приёмы по неделям" icon="line" description="Закрытые приёмы; с ноября реже — стоит спросить, что мешает">
          <LineChart labels={WEEKS} unit="за неделю" whole height={180} partialLast caption="Закрытые приёмы по неделям"
            series={[{ label: "Приёмы", color: "var(--s1)", area: true, values: VISITS }]} />
        </Section>
        <div className="adm-cols adm-cols-even">
          <Section title="Активация" icon="check">
            <Steps label="Шаги активации" items={[
              { label: "Назвала кабинет", date: shortDate(c.steps.named!) },
              { label: "Добавила клиентку", date: c.steps.client && shortDate(c.steps.client) },
              { label: "Закрыла первый приём", date: c.steps.visit && shortDate(c.steps.visit) },
              { label: "Вернулась на второй неделе", date: c.steps.week2 && shortDate(c.steps.week2) },
            ]} />
          </Section>
          <Section title="Функции за 30 дней" icon="bars" description="Сколько приёмов прошло с функцией">
            <Shares label="Функции кабинета" rows={[
              { key: "close", label: "Закрытие приёма", value: 100 },
              { key: "photo", label: "Фото до и после", value: 82 },
              { key: "batch", label: "Партии", value: 64 },
              { key: "plan", label: "План процедур", value: 18 },
            ]} />
          </Section>
        </div>
      </div>

      <div className="stack">
        <Section title="Подписка" icon="card">
          <dl className="facts">
            <div><dt>Версия</dt><dd>Pro</dd></div>
            <div><dt>Оплачено до</dt><dd>{dateText(c.paidUntil!)}</dd></div>
            <div><dt>Долг</dt><dd>{money(PRICE.pro)} сум</dd></div>
            <div><dt>Источник</dt><dd>{c.source}</dd></div>
          </dl>
          <div className="row"><Button size="sm">Продлить на 7 дней</Button><Button size="sm" variant="ghost">Перевести на базовую</Button></div>
        </Section>
        <Section title="Оплаты" icon="cash" count={4} flush>
          <ul className="list" style={{ paddingInline: 18 }}>
            {[["22.10", "Payme"], ["22.09", "Перевод"], ["21.08", "Наличные"], ["20.07", "Перевод"]].map(([date, how]) => <li key={date} className="lrow">
              <span className="lrow-main"><span className="lrow-title">{money(PRICE.pro)} сум</span><span className="lrow-sub">{date} · {how} · Pro на месяц</span></span>
            </li>)}
          </ul>
        </Section>
        <Section title="Заметка и следующий шаг" icon="edit">
          <Field label="Заметка"><textarea defaultValue="Работает одна, приёмы в основном по субботам. В ноябре уехала на учёбу — спросить, вернулась ли." /></Field>
          <div className="row"><Field label="Следующий шаг"><input defaultValue="Позвонить про оплату" /></Field><Field label="Когда"><input type="date" defaultValue="2026-11-25" /></Field></div>
          <div className="row"><Button size="sm">Сохранить</Button></div>
        </Section>
        <Section title="Сообщения от кабинета" icon="send" count={messages.length}>
          <EventFeed label="Сообщения" items={messages.map(item => ({ when: item.when, icon: "send" as const, tone: "accent" as const, text: item.text }))} />
        </Section>
        <Section title="Вход в кабинет" icon="lock" description="Закрыть вход, не удаляя данные. Косметолог увидит причину.">
          <div className="row"><Button size="sm" variant="danger" icon="lock">Закрыть вход…</Button></div>
        </Section>
      </div>
    </div>
  </div>;
}
