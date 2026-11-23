"use client";

import { useState } from "react";
import { Field, Input, Select } from "../../components/ui";
import { estimatedMoney } from "../../lib/money-format";
import { minutesOf, weekdays } from "../schedule/time";
import { simulate, type Sample, type ScenarioDay, type Scenario } from "./scenario";

export function WhatIf({ days, samples, rate }: { days: ScenarioDay[]; samples: Sample[]; rate: number }) {
  const [weekday, setWeekday] = useState(days.find((d) => d.minutes === 0 && !d.exception)?.weekday ?? 0);
  const [mode, setMode] = useState<Scenario["mode"]>("price");
  const [start, setStart] = useState("09:00"),
    [end, setEnd] = useState("18:00"),
    [raise, setRaise] = useState(false);
  const result = simulate(days, samples, rate, {
    weekday,
    mode,
    start: minutesOf(start),
    end: minutesOf(end),
    pricePercent: raise ? 10 : 0,
  });
  return (
    <details className="profit-fold">
      <summary>Что если изменить график или цены</summary>
      <div className="ui-stack">
        <Field label="Изменение графика">
          <Select value={mode} onChange={(e) => setMode(e.target.value as Scenario["mode"])}>
            <option value="price">Сохранить текущий график</option>
            <option value="add">Добавить рабочий день каждую неделю</option>
            <option value="remove">Убрать рабочий день</option>
            <option value="hours">Сдвинуть часы</option>
          </Select>
        </Field>
        {mode !== "price" && (
          <Field label="День недели">
            <Select value={weekday} onChange={(e) => setWeekday(Number(e.target.value))}>
              {weekdays.map((w, i) => (
                <option value={i} key={w}>
                  {w}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {(mode === "add" || mode === "hours") && (
          <div className="form-grid">
            <Input label="Начало" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
            <Input label="Конец" type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
        )}
        <label className="switch-row">
          <span>Поднять цены на 10 %</span>
          <input type="checkbox" checked={raise} onChange={(e) => setRaise(e.target.checked)} />
        </label>
        <div aria-live="polite">
          {result && Number.isFinite(result.ceiling) ? (
            <>
              <b>При полной загрузке — около {estimatedMoney(result.ceiling)} за месяц</b>
              <p>
                Если все рабочие часы заняты по средней выручке за час, изменение выручки за месяц составит {estimatedMoney(result.delta)}.
                Изменение расходов за месяц — {estimatedMoney(result.rentChange)}.
              </p>
              <p>Дней с изменением графика в этом месяце: {result.affected}. Исключения календаря сохранены.</p>
              {mode === "hours" && (
                <p>
                  {result.retained === null
                    ? "Пока нет приёмов с известным временем в этот день недели."
                    : `В новые часы поместилось бы ${result.retained}% прошедших приёмов этого дня недели.`}
                </p>
              )}
            </>
          ) : (
            <p>Конец рабочего дня должен быть позже начала.</p>
          )}
        </div>
      </div>
    </details>
  );
}
