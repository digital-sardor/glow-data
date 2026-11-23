import type { TransactionSql } from "postgres";
import { dateText, InputError, validDay } from "../../lib/practice";
import { schedulePeriod } from "./data";
import { addDays, defaultDuration, freeIntervals, minutesOf } from "./time";

export type GroupRequest = {
  clientId: string; requestKey: string; planId: string | null; serviceId: string | null;
  first: string; time: string; count: number; every: number; minutes: number;
};

export async function bookGroup(sql: TransactionSql, request: GroupRequest) {
  const { clientId, requestKey, planId, serviceId, first, time, count, every, minutes } = request;
  if (!validDay(first) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || !Number.isInteger(every) || every < 1 || every > 365
    || !Number.isInteger(count) || !Number.isInteger(minutes) || minutes < 0 || minutes > 1440) {
    throw new InputError("Проверьте даты, время и длительность курса.");
  }
  const [previous] = await sql<{ id: string; client_id: string }[]>`
    select id, client_id from glow.schedule_courses where request_key = ${requestKey}`;
  if (previous) {
    if (previous.client_id !== clientId) throw new InputError("Обновите страницу перед записью курса.");
    return previous.id;
  }
  const steps = planId
    ? await sql<{ id: string; service_id: string; minutes: number | null }[]>`
      select st.id, st.service_id, s.minutes from glow.plan_steps st
      join glow.plans p on p.cabinet_id = st.cabinet_id and p.id = st.plan_id
      join glow.services s on s.cabinet_id = st.cabinet_id and s.id = st.service_id
      where st.plan_id = ${planId} and st.client_id = ${clientId} and p.status = 'active'
        and st.status in ('proposed', 'agreed', 'postponed') order by st.position`
    : [];
  const total = planId ? steps.length : count;
  if (total < 1 || total > 12 || (total - 1) * every > 365) {
    throw new InputError("Выберите от 1 до 12 незаписанных процедур в пределах года.");
  }
  const [service] = !planId && serviceId ? await sql<{ minutes: number | null }[]>`select minutes from glow.services where id = ${serviceId}` : [];
  if (!planId && !service) throw new InputError("Выберите услугу из прайса.");
  const dateEnd = addDays(first, (total - 1) * every);
  const { days, clock } = await schedulePeriod(sql, first, dateEnd);
  const startsAt = minutesOf(time);
  const bookings = Array.from({ length: total }, (_, index) => {
    const period = days[index * every];
    const step = steps[index];
    const duration = minutes || Math.min(1440, step?.minutes ?? service?.minutes ?? defaultDuration);
    const earliest = period.date === clock.day ? minutesOf(clock.time) + 1 : 0;
    const fits = period.hours && period.date >= clock.day && freeIntervals(period.hours, period.busy, earliest)
      .some(gap => gap.start <= startsAt && startsAt + duration <= gap.end);
    if (!fits) throw new InputError(`${dateText(period.date)} в ${time} подходящего окна нет. Выберите другую дату, время или интервал.`);
    return {
      client_id: clientId, service_id: step?.service_id ?? serviceId, plan_step_id: step?.id ?? null,
      scheduled_on: period.date, scheduled_at: time, duration_minutes: duration,
    };
  });
  const [course] = await sql<{ id: string }[]>`insert into glow.schedule_courses (client_id, request_key)
    values (${clientId}, ${requestKey}) returning id`;
  await sql`insert into glow.appointments ${sql(bookings.map(booking => ({ ...booking, schedule_course_id: course.id })))}`;
  if (steps.length) await sql`update glow.plan_steps set status = 'booked' where id in ${sql(steps.map(step => step.id))}`;
  return course.id;
}
