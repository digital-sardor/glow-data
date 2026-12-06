export const defaultDuration = 60;

export type Workday = { weekday: number; from: string; to: string };
export type ExceptionKind = "off" | "vacation" | "hours";
export type ScheduleException = {
  id: string; start: string; end: string; kind: ExceptionKind; from: string | null; to: string | null;
};
export type WorkHours = { from: string; to: string };
export type ScheduleRules = { weekly: Workday[]; exceptions: ScheduleException[] };
export type Interval = { start: number; end: number };
export type AppointmentTime = { date: string; time: string; minutes: number };

export const weekdays = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
export const exceptionLabels = { off: "Выходной", vacation: "Отпуск", hours: "Свои часы" };

export function addDays(day: string, count: number) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

export function weekday(day: string) {
  return (new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7;
}

export function mondayOf(day: string) {
  return addDays(day, -weekday(day));
}

export function monthRange(month: string) {
  const from = month + "-01";
  const date = new Date(from + "T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + 1, 0);
  return { from, to: date.toISOString().slice(0, 10) };
}

export function dateRange(from: string, to: string) {
  const days: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    days.push(day);
    if (day === to) break;
  }
  return days;
}

export function minutesOf(time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

export function timeOf(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

export function endTime(time: string, duration: number) {
  const end = minutesOf(time) + duration;
  return timeOf(end % 1440) + (end >= 1440 ? " (+1 день)" : "");
}

export function scheduleFor(date: string, { weekly, exceptions }: ScheduleRules): { hours: WorkHours | null; off?: string } {
  const exception = exceptions.find(row => row.start <= date && date <= row.end);
  if (exception) {
    if (exception.kind === "hours" && exception.from && exception.to) return { hours: { from: exception.from, to: exception.to } };
    return { hours: null, off: exceptionLabels[exception.kind] };
  }
  const rule = weekly.find(row => row.weekday === weekday(date));
  if (rule) return { hours: rule };
  return { hours: null, off: weekly.length ? "Нерабочий день" : undefined };
}

export function bookingWarning(day: string, time: string, duration: number, rules: ScheduleRules) {
  const { hours, off } = scheduleFor(day, rules);
  if (off) return `${off}. Запись можно сохранить.`;
  const start = minutesOf(time);
  if (hours && Number.isFinite(start) && (start < minutesOf(hours.from) || start + duration > minutesOf(hours.to))) {
    return `Запись выходит за рабочие часы (${hours.from}–${hours.to}). Её можно сохранить.`;
  }
  return "";
}

export function bookingConflicts<T extends AppointmentTime & { id: string }>(
  day: string, time: string, minutes: number,
  appointments: readonly T[], excludeId?: string,
) {
  const previous = addDays(day, -1);
  const next = addDays(day, 1);
  const start = minutesOf(time);
  const end = start + minutes;
  return appointments.filter(appointment => {
    if (appointment.id === excludeId) return false;
    const offset = appointment.date === day ? 0 : appointment.date === previous ? -1440 : appointment.date === next ? 1440 : null;
    if (offset === null) return false;
    const bookedStart = minutesOf(appointment.time) + offset;
    return bookedStart < end && start < bookedStart + appointment.minutes;
  });
}

export function hasBookingConflict(
  day: string, time: string, minutes: number,
  appointments: readonly (AppointmentTime & { id: string })[], excludeId?: string,
) {
  return bookingConflicts(day, time, minutes, appointments, excludeId).length > 0;
}

export function occupiedIntervals(day: string, appointments: AppointmentTime[]) {
  const previous = addDays(day, -1);
  return mergeIntervals(appointments.flatMap(appointment => {
    const offset = appointment.date === day ? 0 : appointment.date === previous ? -1440 : null;
    if (offset === null) return [];
    const start = minutesOf(appointment.time) + offset;
    const end = Math.min(1440, start + appointment.minutes);
    return end > 0 ? [{ start: Math.max(0, start), end }] : [];
  }));
}

export function mergeIntervals(intervals: Interval[]) {
  const merged: Interval[] = [];
  for (const item of [...intervals].sort((a, b) => a.start - b.start)) {
    const previous = merged.at(-1);
    if (previous && previous.end >= item.start) previous.end = Math.max(previous.end, item.end);
    else merged.push({ ...item });
  }
  return merged;
}

export function freeIntervals(hours: WorkHours, busy: Interval[], earliest = 0) {
  let start = Math.max(minutesOf(hours.from), earliest);
  const end = minutesOf(hours.to);
  const gaps: Interval[] = [];
  for (const block of busy) {
    if (block.end <= start) continue;
    if (block.start >= end) break;
    if (block.start > start) gaps.push({ start, end: block.start });
    start = Math.max(start, block.end);
  }
  if (start < end) gaps.push({ start, end });
  return gaps;
}

export function dayCapacity(hours: WorkHours | null, busy: Interval[]) {
  const totalMinutes = hours ? minutesOf(hours.to) - minutesOf(hours.from) : 0;
  const freeMinutes = hours ? freeIntervals(hours, busy).reduce((sum, block) => sum + block.end - block.start, 0) : 0;
  const bookedMinutes = totalMinutes - freeMinutes;
  return { totalMinutes, bookedMinutes, freeMinutes, load: totalMinutes ? bookedMinutes / totalMinutes : 0 };
}
