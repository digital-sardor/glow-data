import { inCabinet } from "../../lib/session";
import { AnchorDetails } from "../../components/ui/anchor-details";
import { randomUUID } from "node:crypto";
import { ActionLink, Disclosure, Icon, MoneyInput, Section, Stack } from "../../components/ui";
import { SuccessMark } from "../../components/ui/cards";
import { MutationForm } from "../../components/ui/mutation-form";
import { businessClock, dateText, money } from "../../lib/practice";
import { cashDay } from "../profit/cash";
import { CashMovement } from "../profit/payments";
import { messageHref } from "../retention/messages";
import { appointmentUrl, openBookings } from "./bookings";
import { countCash, reviewReminder } from "./close-actions";
import { loadTomorrowStep } from "../schedule/tomorrow-ui";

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
  const { matched, difference, changed } = cash;
  const cashStatus = !cash.last ? "Сверить кассу" : changed ? "После сверки были операции"
    : matched ? "Наличные сошлись" : `Расхождение ${money(difference!)}`;
  const steps = [!open.length, matched, !reminders.length];
  const done = steps.filter(Boolean).length;
  const tomorrow = await loadTomorrowStep(date);
  // Три шага — три строки с одинаковой отметкой: счётчик «N из 3» совпадает с тем, что видно (P1: «0 из 3», а строк пять).
  const mark = (ok: boolean) => <span className="close-step-mark" data-done={ok || undefined} aria-hidden="true">{ok && <Icon name="check" />}</span>;
  return (
    <Section id="day-close" className="dayplan" title="Закрыть день" icon="check" description={`${dateText(date)} · ${done} из 3`}>
      <AnchorDetails className="dayplan-close" open={!!cash.last || undefined}>
        <summary className="dayplan-close-open">
          <Icon name="check" /><span>Закрыть день</span><span className="dayplan-close-count" data-done={done === 3 || undefined}>{done} из 3</span>
          <Icon name="chevron-down" className="chev" />
        </summary>
        <Stack>
          {done === 3 && <SuccessMark title="Всё закрыто. Вечер ваш.">Приёмы и касса проверены.</SuccessMark>}
          <ol className="close-steps">
            <li className="close-step">
              {mark(steps[0])}
              <div className="close-step-body">
                {open.length ? <Disclosure summary={`Незакрытые приёмы · ${open.length}`}>
                  {open.map(row => <ActionLink key={row.id} size="sm" href={appointmentUrl(row.id)}>{row.time} · {row.name}</ActionLink>)}
                </Disclosure> : <p className="close-step-done">Все приёмы закрыты</p>}
              </div>
            </li>
            <li className="close-step">
              {mark(steps[1])}
              <div className="close-step-body">
                <Disclosure id="day-cash" summary={cashStatus} open={!open.length && !reminders.length && !matched}>
                  <Stack>
                    <CashMovement cash={cash} />
                    {cash.last && <p>По учёту на момент сверки {money(cash.last.expected)}, при последнем пересчёте {money(cash.last.counted)}.
                      {changed && ` Сейчас по учёту ${money(cash.last.opening + cash.movement)}. Сверьте кассу повторно.`}
                      {!changed && !matched && " Проверьте операции и повторите пересчёт."}</p>}
                    <MutationForm save={countCash} submit="Сохранить сверку" done="Сверка сохранена">
                      <input type="hidden" name="day" value={date} />
                      <input type="hidden" name="key" value={randomUUID()} />
                      <MoneyInput label="Наличные на начало дня" name="opening" defaultValue={cash.last?.opening} required />
                      <MoneyInput label="Наличные при пересчёте" name="counted" required />
                    </MutationForm>
                  </Stack>
                </Disclosure>
              </div>
            </li>
            <li className="close-step">
              {mark(steps[2])}
              <div className="close-step-body">
                {!reminders.length ? <p className="close-step-done">Напоминания на завтра обработаны</p>
                  : <p className="close-step-title">Напомнить о записи завтра · {reminders.length}</p>}
                {reminders.map((row) => {
                  const href = messageHref(
                    row,
                    `${row.name}, здравствуйте! Напоминаю о вашей записи ${dateText(row.date)} в ${row.time}.`,
                  );
                  return (
                    <Disclosure key={row.id} id={"reminder-" + row.id} summary={`${row.time} · ${row.name}`}>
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
                {/* Pro «Подготовка к завтра» — внутри шага про завтра, а не четвёртой строкой (K, 24.11; P1). */}
                {tomorrow}
              </div>
            </li>
          </ol>
        </Stack>
      </AnchorDetails>
    </Section>
  );
}
