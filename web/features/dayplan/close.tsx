import { inCabinet } from "../../lib/session";
import { DayAnchors, DayLink } from "./jump";
import { randomUUID } from "node:crypto";
import { ActionLink, Disclosure, Icon, MoneyInput, Section, Stack } from "../../components/ui";
import { CloseDayList, type CloseDayItem } from "../../components/ui/close-day";
import { MutationForm } from "../../components/ui/mutation-form";
import { businessClock, dateText, money } from "../../lib/practice";
import { cashDay } from "../profit/cash";
import { messageHref } from "../retention/messages";
import { appointmentUrl, openBookings } from "./bookings";
import { countCash, reviewReminder } from "./close-actions";

export async function DayClose({ date }: { date: string }) {
  const data = await inCabinet(async (sql) => {
    const clock = await businessClock(sql);
    if (date > clock.day) return null;
    const bookings = await openBookings(sql, date);
    return {
      open: bookings.filter((row) => row.date === date),
      cash: await cashDay(sql, date),
      reminders: bookings.filter(
        (row) => date === clock.day && row.date > date && row.mayContact && !row.reminded,
      ),
    };
  });
  if (!data) return null;
  const { cash, open, reminders } = data;
  const matched =
    cash.last !== null &&
    cash.last.expected === cash.last.counted &&
    cash.last.expected === cash.last.opening + cash.movement;
  const items: CloseDayItem[] = [
    {
      id: "visits",
      icon: "today",
      title: open.length ? `Незакрытые приёмы · ${open.length}` : "Все приёмы закрыты",
      done: !open.length,
      locked: true,
      sub: open.map((row) => row.time + " · " + row.name).join(", "),
      action: open[0] && (
        <ActionLink size="sm" href={appointmentUrl(open[0].id)}>
          К приёму
        </ActionLink>
      ),
    },
    {
      id: "cash",
      icon: "cash",
      title: matched ? "Наличные сошлись" : "Сверить наличные",
      done: matched,
      locked: true,
      sub: `Движение за день ${money(cash.movement)}`,
      action: <DayLink href="#day-cash" label="К сверке" />,
    },
    {
      id: "reminders",
      icon: "send",
      title: reminders.length ? `Напоминания на завтра · ${reminders.length}` : "Напоминаний не осталось",
      done: !reminders.length,
      locked: true,
      action: reminders[0] && <DayLink href={"#reminder-" + reminders[0].id} label="Посмотреть" />,
    },
  ];
  return (
    <Section id="day-close" className="dayplan" title="Закрыть день" icon="check" description={dateText(date)}>
      <DayAnchors section="day-close" date={date} />
      {/* Одной кнопкой (перестройка 24.11, K): на «Сегодня» — строка с прогрессом, проверки раскрываются по касанию
         или по ссылке из плана и уведомлений (DayAnchors раскрывает и это раскрытие). Всё закрыто — раскрыто с итогом. */}
      <details className="dayplan-close" open={items.every((row) => row.done) || undefined}>
      {/* Свёрнуто — такая же строка, как «Записи» и «Кому написать» рядом (K, круг 8): без заголовка карточки. */}
      <summary className="dayplan-close-open">
        <Icon name="check" /><span>Закрыть день</span><span className="dayplan-close-count">{items.filter((row) => row.done).length} из {items.length}</span>
        <Icon name="chevron-down" className="chev" />
      </summary>
      <Stack>
        <fieldset className="dayplan-checks" disabled>
          <legend className="visually-hidden">Результаты проверок дня</legend>
          <CloseDayList
            key={date + items.map((row) => Number(row.done)).join("")}
            items={items}
            summary={<span>Приёмы и касса проверены.</span>}
          />
        </fieldset>
        <Disclosure id="day-cash" summary="Пересчитать кассу" icon="cash">
          <Stack>
            <p>
              Наличными получено {money(cash.incoming)}, выдано {money(cash.outgoing)}, на расходы ушло{" "}
              {money(cash.expenses)}.
            </p>
            {cash.last && (
              <p>
                По учёту {money(cash.last.opening + cash.movement)}, при последнем пересчёте{" "}
                {money(cash.last.counted)}.
                {matched
                  ? " Всё сошлось."
                  : ` Разница ${money(cash.last.counted - cash.last.opening - cash.movement)}. Проверьте операции и пересчитайте кассу.`}
              </p>
            )}
            <MutationForm save={countCash} submit="Сохранить сверку" done="Сверка сохранена">
              <input type="hidden" name="day" value={date} />
              <input type="hidden" name="key" value={randomUUID()} />
              <MoneyInput
                label="Наличные на начало дня"
                name="opening"
                defaultValue={cash.last?.opening}
                required
              />
              <MoneyInput label="Наличные при пересчёте" name="counted" required />
            </MutationForm>
          </Stack>
        </Disclosure>
        {reminders.map((row) => {
          const href = messageHref(
            row,
            `${row.name}, здравствуйте! Напоминаю о вашей записи ${dateText(row.date)} в ${row.time}.`,
          );
          return (
            <Disclosure
              key={row.id}
              id={"reminder-" + row.id}
              icon="send"
              summary={`${row.name} · завтра в ${row.time}`}
            >
              <Stack>
                <p>{row.service ?? "Запись на приём"}</p>
                {href ? (
                  <ActionLink href={href} target="_blank" rel="noreferrer">
                    Открыть черновик
                  </ActionLink>
                ) : (
                  <ActionLink href={`/cabinet/clients/${row.clientId}`}>Контакты клиента</ActionLink>
                )}
                <MutationForm save={reviewReminder} submit="Напоминание обработано" done="Отметка сохранена">
                  <input type="hidden" name="day" value={date} />
                  <input type="hidden" name="time" value={row.time} />
                  <input type="hidden" name="appointment" value={row.id} />
                </MutationForm>
              </Stack>
            </Disclosure>
          );
        })}
      </Stack>
      </details>
    </Section>
  );
}
