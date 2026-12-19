import { initialPhotos } from "../../lib/initial-photos";
import { ThumbnailLinks } from "../../components/ui/photo-preview";
import "./dayplan.css";
import { DayLink } from "./jump";
import { ActionLink, AlertRow, Disclosure, Empty, Icon, Section, Stack } from "../../components/ui";
import { ActionItem, ActionList, NowCard } from "../../components/ui/cards";
import { dateText, money } from "../../lib/practice";
import { endTime, minutesOf } from "../schedule/time";
import { appointmentUrl } from "./bookings";
import { dayPlan, type DayAction } from "./index";
import { can } from "../../lib/features";

const icons = { return: "send", debt: "debt", remind: "bell", prepare: "plan", buy: "stock" } as const;

function ActionRows({ rows }: { rows: DayAction[] }) {
  return (
    <ActionList label="Действия на день">
      {rows.map((row) => (
        <ActionItem
          key={row.id}
          icon={row.occasion === "birthday" ? "birthday" : icons[row.kind]}
          person={row.person}
          photoId={row.photoId}
          thumbHash={row.thumbHash}
          tone={row.kind === "debt" ? "bad" : row.occasion === "birthday" ? "birthday" : row.kind === "buy" || row.kind === "remind" ? "warn" : "accent"}
          title={row.title}
          reason={row.reason}
          amount={row.amount}
          amountLabel={row.amountLabel}
          action={row.button === "Написать"
            ? <ActionLink href={row.href} size="sm" className="day-message" icon={row.href.includes("wa.me") ? "whatsapp" : "telegram"}
              title={row.href.includes("wa.me") ? "Написать в WhatsApp" : "Написать в Telegram"}>Написать</ActionLink>
            : <DayLink href={row.href} label={row.button} />}
        />
      ))}
    </ActionList>
  );
}

export async function TodayPlan({ date, view }: { date: string; view?: string }) {
  if (view && view !== "day") return null;
  const plan = await dayPlan(date);
  if (!plan) return null;
  const retention = await can("retention");
  const { current, overdue, balance, last, clock } = plan;
  // Ближайшая запись уже стоит карточкой «Сейчас» — в плане её строку «Подготовить» не повторяем (круг 6–7: одна
  // клиентка трижды). Что подготовить по паспорту услуги — переносим фактом в карточку.
  const currentHref = current && balance ? appointmentUrl(current.id) : null;
  const currentPrep = plan.actions.find((row) => row.kind === "prepare" && row.href === currentHref);
  const prepText = currentPrep?.reason.split(" · ").find((part) => part.startsWith("Подготовить ") && part !== "Подготовить приём");
  const actions = currentPrep ? plan.actions.filter((row) => row !== currentPrep) : plan.actions;
  const wait = current ? minutesOf(current.time) - minutesOf(clock.time) - (current.date < date ? 1440 : 0) : 0;
  const kinds: DayAction["kind"][] = ["prepare", "debt", "return", "remind", "buy"];
  const groups = kinds.map((kind) => actions.filter((row) => row.kind === kind));
  const highlights = groups.flatMap((group) => group.slice(0, 1));
  const visible = [...highlights, ...groups.flatMap((group) => group.slice(1))].slice(0, 15);
  const links = await initialPhotos([current?.avatarPhoto,...visible.map(row=>row.photoId)],true);
  return (
    <ThumbnailLinks links={links}>
    <div className="cols cols-even dayplan" id="day-plan">
      <div className="col">
        {current && balance ? (
          <NowCard
            when={`${current.time}–${endTime(current.time, current.minutes)}`}
            status={wait > 0 ? (wait < 60 ? `Через ${wait} мин` : `Через ${Math.floor(wait / 60)} ч${wait % 60 ? ` ${wait % 60} мин` : ""}`) : "Идёт приём"}
            name={current.name}
            clientHref={`/cabinet/clients/${current.clientId}`}
            wait={wait}
            photoId={current.avatarPhoto}
            thumbHash={current.avatarHash}
            service={current.service ?? "Услуга пока не указана"}
            facts={[
              ...(current.contraindications
                ? [{ icon: "shield" as const, tone: "warn" as const, text: current.contraindications }]
                : []),
              ...(plan.visitNotes && current.note ? [{ icon: "agreement" as const, text: current.note }] : []),
              ...(prepText ? [{ icon: "syringe" as const, text: prepText }] : []),
              ...(Number(balance.debt)
                ? [{ icon: "debt" as const, tone: "bad" as const, text: `Долг ${money(balance.debt)}` }]
                : [
                    {
                      icon: "advance" as const,
                      text: Number(balance.advance) ? `Аванс ${money(balance.advance)}` : "Без аванса",
                    },
                  ]),
              { icon: "clock", text: last ? `Последний визит ${dateText(last.day)}` : "Первый визит" },
            ]}
            action={
              <ActionLink href={appointmentUrl(current.id)} variant="primary">
                Открыть приём
              </ActionLink>
            }
          />
        ) : overdue ? <AlertRow tone="warn" icon="clock" title="Есть незакрытые приёмы"
            action={<ActionLink href={appointmentUrl(overdue.id)} variant="primary" size="sm">Закрыть приём</ActionLink>}>
            {overdue.time} · {overdue.name}
          </AlertRow>
          : <AlertRow icon="today" title={plan.hasVisits ? "Новых приёмов сегодня больше нет" : "Свободный день"}
            action={<ActionLink aria-label="Новая запись на свободный день" href="#quick-appointment" size="sm" icon="plus">Записать</ActionLink>} />}
      </div>
      <Section title="План дня" icon="plan">
        {actions.length ? (
          <Stack>
            <ActionRows rows={visible.slice(0, 4)} />
            {visible.length > 4 && (
              <Disclosure summary={`Ещё в плане · ${actions.length - 4}`}>
                <ActionRows rows={visible.slice(4)} />
                {/* Длинный хвост — внутри раскрытия, а не абзацем под планом (перестройка 24.11, K). */}
                {actions.length > visible.length && <p className="muted small">
                  Остальные {actions.length - visible.length} — в расписании, расчётах клиентов и на складе.
                </p>}
              </Disclosure>
            )}
            {/* Вход в «Вернуть»: при открытом плане отдельного блока на «Сегодня» нет, поводы уже в плане (K, круг 6). */}
            {retention && <ActionLink href="/cabinet/retention" variant="ghost" size="sm" icon="send">Весь список «Вернуть»</ActionLink>}
          </Stack>
        ) : (
          <Empty icon="check" title="На сегодня действий пока нет" />
        )}
      </Section>
    </div>
    </ThumbnailLinks>
  );
}
