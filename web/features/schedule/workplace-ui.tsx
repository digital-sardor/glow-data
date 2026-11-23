import { Disclosure, Field, Input, Section, Select, Stack } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { cabinet } from "../../lib/practice";
import { weekdays } from "./time";
import { removeWorkplace, saveWorkplace, saveWorkplaceDays } from "./workplace-actions";
import { placeFor, readWorkplaces } from "./workplaces";

export async function WorkplaceSettings() {
  const { places, days } = await cabinet(readWorkplaces);
  return <>
    <Section title="Места работы" className="schedule-advanced" id="schedule-workplaces" description="Сохраните до двух адресов, затем выберите место для каждого дня.">
      <Stack>
        {([1, 2] as const).map(slot => {
          const place = places.find(item => item.slot === slot);
          return <Disclosure key={slot} summary={place?.name ?? (slot === 1 ? "Добавить первое место" : "Добавить второе место")} icon="plan">
            <MutationForm save={saveWorkplace.bind(null, slot)} submit="Сохранить место" done="Место сохранено">
              <Input label="Название места" name="name" defaultValue={place?.name} maxLength={80} required />
              <Input label="Адрес" name="address" defaultValue={place?.address} maxLength={240} required />
            </MutationForm>
            {place && <MutationForm save={removeWorkplace.bind(null, place.id)} submit="Убрать место" done="Место убрано"><></></MutationForm>}
          </Disclosure>;
        })}
      </Stack>
    </Section>
    {places.length > 0 && <Section title="Места по дням" className="schedule-advanced" id="schedule-workplaces-days">
      <Disclosure summary="Назначить место по дням недели" icon="today">
        <MutationForm save={saveWorkplaceDays} submit="Сохранить места по дням" done="Места по дням сохранены">
          <div className="schedule-place-days">
            {weekdays.map((day, index) => <Field key={index} label={day}><Select name={`workplace-${index}`}
              defaultValue={days.find(item => item.weekday === index)?.id ?? ""}>
              <option value="">Без места</option>
              {places.map(place => <option key={place.id} value={place.id}>{place.name}</option>)}
            </Select></Field>)}
          </div>
        </MutationForm>
      </Disclosure>
    </Section>}
  </>;
}

export async function WorkplaceAppointment({ date }: { date: string }) {
  const place = await placeFor(date);
  return place ? <Section title="Место приёма" className="schedule-advanced"><p><strong>{place.name}</strong> · {place.address}</p></Section> : null;
}

export async function workplacesPreview() {
  const { places } = await cabinet(readWorkplaces);
  return places.length ? { label: "Сохранённых мест работы", value: places.length } : null;
}
