import type { ReactNode } from "react";
import { MessageSketch, ProfitSketch, ReturnSketch, VisitSketch } from "./sketches-b";
import { AdvisorSketch, BasicSketch, CloseDaySketch, TodaySketch } from "./sketches-c";
import { PassportSketch, ScheduleSketch, ServicesSketch, SettingsSketch, WeekSketch } from "./sketches-a";

/* Реестр эскизов v9: ключ адреса → экран, раздел нижней панели, кто собирает. */

export type SketchSpec = { key: string; title: string; section?: string; task?: boolean; owner: string; render: () => ReactNode };

export const SKETCHES: SketchSpec[] = [
  { key: "services", title: "Услуги · прайс", owner: "U", render: () => <ServicesSketch /> },
  { key: "passport", title: "Паспорт услуги", owner: "U", render: () => <PassportSketch /> },
  { key: "settings", title: "Настройки и версия", owner: "Ядро", render: () => <SettingsSketch /> },
  { key: "schedule", title: "График, загрузка, потолок", owner: "R + D", render: () => <ScheduleSketch /> },
  { key: "visit", title: "Приём: повтор, дробный расход, таймер, следующий визит", task: true, owner: "U + S + R", render: () => <VisitSketch /> },
  { key: "return", title: "Вернуть", section: "clients", owner: "V", render: () => <ReturnSketch /> },
  { key: "message", title: "Лист «Написать»", section: "clients", owner: "V", render: () => <MessageSketch /> },
  { key: "profit", title: "Расходы, прибыль, цель, доход в час, «что если»", section: "finances", owner: "D", render: () => <ProfitSketch /> },
  { key: "today", title: "Сегодня: «Сейчас», план дня, лента и счётчик", section: "today", owner: "R + V", render: () => <TodaySketch /> },
  { key: "closeday", title: "Закрыть день", task: true, owner: "R", render: () => <CloseDaySketch /> },
  { key: "advice", title: "Пульс и Советник", section: "analytics", owner: "D", render: () => <AdvisorSketch /> },
  { key: "pro", title: "Базовая версия: закрытые карточки Pro", section: "today", owner: "Ядро", render: () => <BasicSketch /> },
  { key: "week", title: "Неделя и месяц на «Сегодня»", section: "today", owner: "R", render: () => <WeekSketch /> },
];
