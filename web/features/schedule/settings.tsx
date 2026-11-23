import { can } from "../../lib/features";
import { ActionLink, Section, Stack } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { WorkdayPicker } from "../../components/ui/schedule-pick";
import { businessClock, cabinet, windowText } from "../../lib/practice";
import { workHours } from "./data";
import { ExceptionFields } from "./exception-fields";
import { addException, removeException, saveWorkweek } from "./settings-actions";
import { addDays, exceptionLabels } from "./time";

export async function ScheduleSettings() {
  const { today, weekly, exceptions } = await cabinet(async sql => {
    const { day: today } = await businessClock(sql);
    return { today, ...await workHours(addDays(today, -30), undefined, sql) };
  });
  return <>
    <Section id="schedule-work" title="График работы">
      <MutationForm save={saveWorkweek} submit="Сохранить график" variant="primary" done="График сохранён">
        <WorkdayPicker key={JSON.stringify(weekly)} name="workdays" defaultValue={weekly} />
      </MutationForm>
      {await can("growthShare") && <ActionLink href="/cabinet/growth/windows" size="sm" variant="quiet">Картинка свободных окон</ActionLink>}
    </Section>
    <Section id="schedule-work-exceptions" className="schedule-settings" title="Исключения из графика" description="Укажите одну дату или диапазон, когда меняются обычные часы.">
      <Stack>
        <MutationForm save={addException} submit="Добавить исключение" done="Исключение добавлено">
          <ExceptionFields today={today} />
        </MutationForm>
        {exceptions.length > 0 && <ul className="ui-stack schedule-list">
          {exceptions.map(item => <li key={item.id}>
            <div className="schedule-list-label"><b>{exceptionLabels[item.kind]}</b>
              <span className="small">{windowText(item.start, item.end)}{item.from && ` · ${item.from}–${item.to}`}</span>
            </div>
            <MutationForm save={removeException} submit="Убрать" done="Исключение убрано">
              <input type="hidden" name="exception" value={item.id} />
            </MutationForm>
          </li>)}
        </ul>}
      </Stack>
    </Section>
  </>;
}
