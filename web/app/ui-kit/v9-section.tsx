import type { ReactNode } from "react";
import { ActionLink, Button, Empty, Section } from "../../components/ui";
import { ActionItem, ActionList, AdviceCard, KpiTile, ProLock, SuccessMark } from "../../components/ui/cards";
import { CloseDayList } from "../../components/ui/close-day";
import type { EmptyArtName } from "../../components/ui/empty-art";
import { MessageComposer } from "../../components/ui/message";
import { Meter } from "../../components/ui/meters";
import { QtyInput } from "../../components/ui/quantity";
import { WorkdayPicker } from "../../components/ui/schedule-pick";
import { TierSwitch } from "../../components/ui/tier";
import { ProcedureTimer } from "../../components/ui/timer";
import { DayTimeline } from "../../components/ui/week";
import { SCENE, SCENE_TIME, cabinet, rangeText, client, dayItems, dayTimeline, money, returnList, service, sum, workSchedule } from "./screens/data";

/* UI kit v9 на общей витрине: новые компоненты вживую, движение, пустые состояния. Числа — из демо-кабинета (контрольный пример). */

const motion: [string, string, string][] = [
  ["--d-press", "110 мс", "нажатие: кнопка сжимается до 0,97"],
  ["--d-fast", "160 мс", "наведение, смена цвета"],
  ["--d-base", "240 мс", "смена состояния: чип, переключатель, вкладка"],
  ["--d-sheet", "380 мс", "лист снизу и окно"],
  ["--d-draw", "520 мс", "рисование линий: график, галочка, рисунок пустого места"],
  ["--e-out", "выход быстрый", "всё, что появляется"],
  ["--e-inout", "плавно туда и обратно", "перемещение на месте"],
];
const arts: [EmptyArtName, string][] = [["day", "Нет записей"], ["clients", "Нет клиентов"], ["stock", "Нет партий"], ["chart", "Мало данных"], ["message", "Нет касаний"], ["money", "Нет расходов"], ["calendar", "Нет исключений"]];

function Sample({ title, children }: { title: string; children: ReactNode }) {
  return <div className="kit-sample"><p className="kit-sample-title">{title}</p>{children}</div>;
}

export function V9Kit() {
  const date = SCENE();
  const dil = client("c-01");
  const back = returnList(date).filter(item => item.kind === "course").slice(0, 2);
  const visits = cabinet().visits.filter(v => v.date === date);
  const done = sum(visits.filter(v => v.time < SCENE_TIME).map(v => v.amount)), total = sum(visits.map(v => v.amount));
  const biorev = service("s-biorev");
  const step = cabinet().plans.find(p => p.clientId === dil.id)?.steps.find(s => s.status !== "сделано");
  const course4 = step ? rangeText(step.from, step.to) : "";
  return <>
    <Section title="Новое в v9: списки действий и карточки" icon="sparkle" description="Одна строка — одно действие с причиной и суммой. Карточка совета — одна мысль, одна кнопка, источник цифры.">
      <Sample title="ActionList · ActionItem"><ActionList label="Образец">
        {back.map(item => <ActionItem key={item.clientId} icon="send" tone="accent" title={`Написать: ${item.name}`} reason={item.reason}
          amount={item.amount} amountLabel={item.amountLabel} action={<Button size="sm" icon="send">Написать</Button>} />)}
      </ActionList></Sample>
      <Sample title="AdviceCard"><AdviceCard tone="accent" icon="course" title={`${back.length} клиентки курса без записи`} action={<ActionLink href="/ui-kit/screens/advice" size="sm">Как выглядит в экране</ActionLink>} source="по планам курсов">
        Следующая процедура в ближайшие три недели, а записи нет: <b>{money(sum(back.map(item => item.amount ?? 0)))} сум</b>.
      </AdviceCard></Sample>
      <Sample title="KpiTile"><dl className="kpis kpis-2">
        <KpiTile label="Выручка дня" money={total} note={`${visits.length} приёмов, ${date.slice(8)}.${date.slice(5, 7)}`} />
        <KpiTile label="Закрыто к 11:25" money={done} delta={`${Math.round(done / total * 100)} % дня`} good />
      </dl></Sample>
      <Sample title="Meter"><Meter label="Счётчик дня" total={total} head={<><b>{money(done)} сум</b><span>из {money(total)}</span></>}
        parts={[{ value: done, label: "Закрыто", tone: "good" }, { value: total - done, label: "Впереди", tone: "hatch" }]} /></Sample>
      <Sample title="ProLock"><ProLock title="Вернуть клиенток" figure={String(back.length)} unit="клиентки курса без записи" text="Закрытая карточка показывает настоящую цифру кабинета и одно действие."
        action={<Button variant="primary" size="sm" icon="sparkle">Открыть в Pro</Button>} /></Sample>
      <Sample title="SuccessMark"><SuccessMark title="Всё закрыто. Вечер ваш.">Пять пунктов вечера отмечены.</SuccessMark></Sample>
    </Section>

    <Section title="Новое в v9: ввод" icon="edit" description="Дробный расход в тысячных, рабочие дни, версия кабинета, сообщение клиентке, таймер процедуры.">
      <Sample title="QtyInput · тысячные (D-046)"><QtyInput name="kit-qty" label={`Расход: ${biorev.name.toLowerCase()}`} unit="шприц" defaultValue={1000} chips={[300, 500, 1000]} /></Sample>
      <Sample title="WorkdayPicker"><WorkdayPicker name="kit-days" defaultValue={workSchedule().map(day => ({ weekday: day.weekday, from: day.from, to: day.to }))} /></Sample>
      <Sample title="TierSwitch (D-045)"><TierSwitch name="kit-tier" defaultValue="pro" /></Sample>
      <Sample title="MessageComposer · система сама не шлёт (D-047)"><MessageComposer to={dil.name} phone={dil.phone} channel="telegram" templates={[
        { key: "course", label: "Курс", text: `${dil.firstName}, здравствуйте! Подходит время четвёртой процедуры курса: окно ${course4}. Когда вам удобно?` },
      ]} /></Sample>
      <Sample title="ProcedureTimer"><ProcedureTimer steps={[{ label: "Анестезия", minutes: 20 }, { label: "Процедура", minutes: 40 }]} /></Sample>
    </Section>

    <Section title="Новое в v9: день" icon="today" description={`Лента дня со свободными окнами и «Закрыть день». Сценарный день — ${date.slice(8)}.${date.slice(5, 7)}, сейчас ${SCENE_TIME}.`}>
      <Sample title="DayTimeline"><DayTimeline items={dayTimeline(date, { date, time: SCENE_TIME }).slice(0, 4).map(item => ({ ...item, href: "#" }))} now={SCENE_TIME} label="Образец ленты" /></Sample>
      <Sample title="CloseDayList"><CloseDayList items={[
        { id: "v", icon: "check", title: `Все ${visits.length} приёмов закрыты`, done: true, locked: true },
        { id: "t", icon: "send", title: `Напомнить о записи на завтра: ${dayItems("2026-11-20").length}`, action: <Button size="sm" icon="send">Написать</Button> },
      ]} /></Sample>
    </Section>

    <Section title="Движение" icon="refresh" description="Пять длительностей и две кривые на весь продукт. Частое — быстрее, редкое — заметнее. При «уменьшить движение» всё мгновенно.">
      <dl className="facts">{motion.map(([token, value, use]) => <div key={token}><dt><code>{token}</code> · {value}</dt><dd>{use}</dd></div>)}</dl>
    </Section>

    <Section title="Пустые состояния" icon="empty" description="Линейный рисунок той же толщины, что значки, одна деталь акцентом. Рисуется один раз при появлении.">
      <div className="kit-arts">{arts.map(([name, title]) => <Empty key={name} art={name} title={title} />)}</div>
      <ActionLink href="/ui-kit/screens" icon="arrow-right">Все эскизы новых экранов</ActionLink>
    </Section>
  </>;
}
