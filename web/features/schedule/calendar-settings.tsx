import { Section, Stack } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { cabinet } from "../../lib/practice";
import { revokeSubscription } from "./calendar-actions";
import { CalendarControl } from "./calendar-control";

export async function CalendarSettings() {
  const active = await cabinet(async sql => (await sql`select created_at from glow.schedule_calendar_tokens`).length > 0);
  return <Section id="schedule-calendar" className="schedule-advanced" title="Календарь на iPhone"
    description="В личном календаре будут только время и длительность приёмов.">
    <Stack>
      <p className="small muted">Скопируйте ссылку. На iPhone откройте «Календарь» → «Календари» → «Добавить календарь» → «Добавить подписной календарь» и вставьте её.</p>
      {active && <p className="small muted">Подписка активна. Если заменить ссылку, предыдущая перестанет обновляться.</p>}
      <CalendarControl active={active} />
      {active && <MutationForm save={revokeSubscription} submit="Отозвать ссылку" done="Ссылка отозвана"><></></MutationForm>}
    </Stack>
  </Section>;
}

export async function calendarPreview() {
  const value = await cabinet(async sql => {
    const [row] = await sql<{ count: number }[]>`select count(*)::int as count from glow.appointments
      where status = 'booked' and scheduled_on between glow.business_date() and glow.business_date() + 366`;
    return row.count;
  });
  return value ? { label: "Записей для календаря", value } : null;
}
