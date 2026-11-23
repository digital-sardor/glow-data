"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from ".";
import "./v9.css";

/* UI kit v9 · таймер процедуры: шаги из паспорта услуги («Анестезия 20 мин», «Маска 15 мин»).
   Крупные цифры, полоса шага, короткий звук по окончании. Время идёт от метки старта — не сбивается, если вкладка спит. */

export type TimerStep = { label: string; minutes: number };

function beep() {
  try {
    const context = new AudioContext();
    const tone = (at: number) => {
      const osc = context.createOscillator(), gain = context.createGain();
      osc.frequency.value = 880; gain.gain.setValueAtTime(0.0001, context.currentTime + at);
      gain.gain.exponentialRampToValueAtTime(0.25, context.currentTime + at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + at + 0.35);
      osc.connect(gain).connect(context.destination); osc.start(context.currentTime + at); osc.stop(context.currentTime + at + 0.4);
    };
    tone(0); tone(0.45);
  } catch { /* без звука */ }
}

const clock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export function ProcedureTimer({ steps }: { steps: TimerStep[] }) {
  const [index, setIndex] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [pausedLeft, setPausedLeft] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const rang = useRef(false);
  const step = steps[index];
  const total = step.minutes * 60;
  const left = startedAt !== null ? Math.max(0, total - (now - startedAt) / 1000) : pausedLeft ?? total;
  const running = startedAt !== null && left > 0;
  const finished = left <= 0;

  useEffect(() => {
    if (startedAt === null) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [startedAt]);
  useEffect(() => {
    if (finished && !rang.current) { rang.current = true; beep(); }
  }, [finished]);

  const start = () => { rang.current = false; const base = pausedLeft ?? total; setStartedAt(Date.now() - (total - base) * 1000); setNow(Date.now()); setPausedLeft(null); };
  const pause = () => { setPausedLeft(left); setStartedAt(null); };
  const go = (next: number) => { setIndex(next); setStartedAt(null); setPausedLeft(null); rang.current = false; };

  return <div className="timer" data-state={finished ? "done" : running ? "run" : "idle"}>
    <ol className="timer-steps" aria-label="Шаги процедуры">
      {steps.map((item, position) => <li key={item.label}>
        <button type="button" aria-current={position === index ? "step" : undefined} onClick={() => go(position)}>
          <b>{item.label}</b><small>{item.minutes} мин</small>
        </button>
      </li>)}
    </ol>
    <p className="timer-clock" role="timer" aria-live="off" aria-label={`${step.label}: осталось ${clock(left)}`}>{clock(left)}</p>
    <div className="timer-bar" aria-hidden="true"><i style={{ transform: `scaleX(${1 - left / total})` }} /></div>
    <p className="timer-note" aria-live="polite">{finished ? `${step.label} — время вышло` : running ? `${step.label} · идёт` : step.label}</p>
    <div className="timer-do">
      {finished
        ? index < steps.length - 1 ? <button type="button" className="btn btn-primary btn-lg" onClick={() => go(index + 1)}><Icon name="arrow-right" />{steps[index + 1].label}</button>
          : <button type="button" className="btn btn-lg" onClick={() => go(0)}><Icon name="refresh" />Сначала</button>
        : running ? <button type="button" className="btn btn-lg" onClick={pause}>Пауза</button>
          : <button type="button" className="btn btn-primary btn-lg" onClick={start}><Icon name="clock" />{pausedLeft !== null ? "Продолжить" : "Запустить"}</button>}
    </div>
  </div>;
}
