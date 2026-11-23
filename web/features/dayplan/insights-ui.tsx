import { ActionLink, Empty, Section } from "../../components/ui";
import { AdviceCard, KpiTile } from "../../components/ui/cards";
import { Meter } from "../../components/ui/meters";
import { dateText, money } from "../../lib/practice";
import { dayActions } from "./index";
import { cabinetPulse } from "./insights";
import { can } from "../../lib/features";

export function DayCounter({ earned, pending, unknown }: { earned: number; pending: number; unknown: number }) {
  const total = earned + pending;
  // Пока ничего не начислено, карточка только повторяла цены записей из плана и читалась как противоречие
  // («500 000 — пока ничего не начислено», круг 8): показываем её после первого завершённого приёма.
  if (earned === 0) return null;
  return (
    <Section id="day-counter" title="Выручка дня" icon="cash">
      {/* До первого начисления полоса — сплошная штриховка «0 из плана»: вместо неё одна строка (круг 7, K). */}
      {earned === 0 && pending > 0 ? (
        <p className="dayplan-counter-wait">
          <b>{money(pending)}</b> <span className="muted">— по записям на сегодня, пока ничего не начислено</span>
          {unknown > 0 && <span className="muted">. Записей без цены: {unknown}</span>}
        </p>
      ) : total > 0 && earned >= 0 ? (
        <Meter
          label="Выручка дня"
          total={total}
          head={
            <>
              <b>{money(earned)}</b>
              <span>из {money(total)} по плану</span>
            </>
          }
          parts={[
            { value: earned, label: "Начислено", tone: "good" },
            { value: pending, label: "Открытые записи", tone: "hatch" },
          ]}
          foot={unknown ? `Записей без цены: ${unknown}. В сумму плана они пока не входят.` : undefined}
        />
      ) : (
        <p>
          Начислено {money(earned)}. Открытые записи с ценой — {money(pending)}.
          {unknown > 0 && ` Записей без цены: ${unknown}.`}
        </p>
      )}
    </Section>
  );
}

function delta(now: number | null, before: number | null, cash = false) {
  if (now === null || before === null) return undefined;
  const change = now - before;
  if (change === 0) return "Без изменений";
  return `${change > 0 ? "+" : "−"}${cash ? money(Math.abs(change)) : Math.abs(change) + " п. п."}`;
}
const percent = (value: number | null) => (value === null ? "—" : String(value) + " %");

export async function Pulse({ date, to }: { date: string; to: string }) {
  const end = to < date ? to : date;
  const { now, before, from, previousFrom, previousEnd } = await cabinetPulse(end);
  return (
    <Section
      id="cabinet-pulse"
      className="dayplan"
      title="Пульс кабинета"
      icon="line"
      description={`${dateText(from)} — ${dateText(end)}. Изменение к ${dateText(previousFrom)} — ${dateText(previousEnd)}.`}
    >
      <dl className="kpis">
        <KpiTile
          label="Вернулись"
          value={percent(now.returning)}
          delta={delta(now.returning, before.returning)}
          note="Уже были до начала периода"
        />
        <KpiTile
          label="Загрузка часов"
          value={percent(now.load)}
          delta={delta(now.load, before.load)}
          note={now.load === null ? "Нет рабочих часов" : "Занято в рабочем графике"}
        />
        <KpiTile
          label="С предоплатой"
          value={percent(now.prepaid)}
          delta={delta(now.prepaid, before.prepaid)}
          note="Из аванса к началу дня"
        />
        <KpiTile
          label="Долги"
          money={now.debt}
          delta={delta(now.debt, before.debt, true)}
          note="На конец периода"
        />
        <KpiTile
          label="Средний чек"
          money={now.average ?? undefined}
          value="—"
          delta={delta(now.average, before.average, true)}
          note="По начислениям за приёмы"
        />
      </dl>
    </Section>
  );
}

export async function Advisor({ date }: { date: string }) {
  const { now, before } = await cabinetPulse(date);
  const actions = await dayActions(date);
  const back = actions.find((a) => a.kind === "return"),
    buy = actions.find((a) => a.kind === "buy"),
    debt = actions.find((a) => a.kind === "debt");
  const suggestions = [];
  if (back)
    suggestions.push(
      <AdviceCard
        key="return"
        icon="send"
        title={back.reason}
        action={
          <ActionLink href={back.href} size="sm">
            {back.button}
          </ActionLink>
        }
      >
        {back.title}
        {back.amount !== undefined && ` · возможная запись ${money(back.amount)}`}.
      </AdviceCard>,
    );
  if (buy)
    suggestions.push(
      <AdviceCard
        key="stock"
        icon="stock"
        tone="warn"
        title={buy.title}
        action={
          <ActionLink href={buy.href} size="sm">
            К закупке
          </ActionLink>
        }
      >
        {buy.reason}
      </AdviceCard>,
    );
  if (debt)
    suggestions.push(
      <AdviceCard
        key="debt"
        icon="debt"
        tone="warn"
        title="Напомнить об остатке оплаты"
        action={
          <ActionLink href={debt.href} size="sm">
            {debt.button}
          </ActionLink>
        }
      >
        {debt.title} · {money(debt.amount ?? 0)} по расчётам клиента.
      </AdviceCard>,
    );
  if (now.load !== null && now.load < 100 && (await can("schedule")))
    suggestions.push(
      <AdviceCard
        key="schedule"
        icon="clock"
        title="Есть время для записей"
        action={
          <ActionLink href="/cabinet?view=week" size="sm">
            К расписанию
          </ActionLink>
        }
      >
        За четыре недели записи заняли {now.load} % рабочих часов. Посмотрите, какие окна свободны на этой неделе.
      </AdviceCard>,
    );
  if (now.average !== null && before.average !== null && now.average < before.average)
    suggestions.push(
      <AdviceCard
        key="check"
        icon="cash"
        title="Средний чек снизился"
        action={
          <ActionLink href="/cabinet/finances" size="sm">
            К финансам
          </ActionLink>
        }
      >
        За четыре недели средний чек составил {money(now.average)}, в предыдущие четыре — {money(before.average)}.
      </AdviceCard>,
    );
  return (
    <Section
      id="day-advisor"
      className="dayplan"
      title="Советник"
      icon="sparkle"
      description={`Подсказки на ${dateText(date)}`}
    >
      {suggestions.length ? (
        <div className="advice-strip">{suggestions.slice(0, 3)}</div>
      ) : (
        <Empty title="Пока нет подсказок" icon="check" />
      )}
    </Section>
  );
}
