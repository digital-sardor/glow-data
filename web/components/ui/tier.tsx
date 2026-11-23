"use client";

import { useState } from "react";
import { Icon } from ".";
import "./v9.css";

/* UI kit v9 · переключатель версии «Базовая / Pro» (D-045). Пока идёт тест — доступен всем, в меню профиля и в «Настройках».
   Две карточки-кнопки: название, одна фраза о сути, что прибавится. Значение уходит в форму скрытым полем `tier`. */

export type Tier = "basic" | "pro";
export type TierAbout = { name: string; line: string; points: string[] };
/** Подписи для витрины и эскизов. В рабочем кабинете передайте `about` с пунктами только готовых функций (или `compact`). */
export const tierAbout: Record<Tier, TierAbout> = {
  basic: { name: "Базовая", line: "Порядок: записать и увидеть.", points: ["Сегодня, неделя, рабочие дни", "Клиенты, приём, фото", "Препараты и деньги за месяц"] },
  pro: { name: "Pro", line: "Рост: платформа возвращает клиентов и считает прибыль.", points: ["«Вернуть» с суммами и сообщения", "Расходы, прибыль, цена рабочего дня", "«План дня», Советник, Аналитика"] },
};

/** `about` — свои подписи (по одной или обе версии). `compact` — без строк-обещаний: только название и одна фраза.
    `submit` — каждая карточка сама отправляет форму (`name=tier`, `value=basic|pro`): обернуть в <form action={…}>.
    Без `submit` — выбор хранится в скрытом поле до общей кнопки «Сохранить». */
export function TierSwitch({ name = "tier", defaultValue, onChange, note, submit, disabled, about: own, compact }: {
  name?: string; defaultValue: Tier; onChange?: (tier: Tier) => void; note?: string; submit?: boolean; disabled?: boolean;
  about?: Partial<Record<Tier, Partial<TierAbout>>>; compact?: boolean;
}) {
  const about = { basic: { ...tierAbout.basic, ...own?.basic }, pro: { ...tierAbout.pro, ...own?.pro } };
  const [tier, setTier] = useState<Tier>(defaultValue);
  const pick = (next: Tier) => { setTier(next); onChange?.(next); };
  return <div className="tier">
    {!submit && <input type="hidden" name={name} value={tier} />}
    <div className="tier-options" role="radiogroup" aria-label="Версия кабинета">
      {(["basic", "pro"] as Tier[]).map(key => <button key={key} type={submit ? "submit" : "button"} name={submit ? name : undefined} value={submit ? key : undefined}
        disabled={disabled} role="radio" aria-checked={tier === key} className="tier-option" data-tier={key} onClick={() => pick(key)}>
        <span className="tier-option-head"><b>{about[key].name}</b><span className="tier-radio" aria-hidden="true">{tier === key && <Icon name="check" />}</span></span>
        <span className="tier-line">{about[key].line}</span>
        {!compact && about[key].points.length > 0 && <span className="tier-points">{about[key].points.map(point => <span key={point}>{point}</span>)}</span>}
      </button>)}
    </div>
    {note && <p className="tier-note"><Icon name="info" />{note}</p>}
  </div>;
}
