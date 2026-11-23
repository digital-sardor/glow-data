import { Banner, Disclosure, Field, Icon, Input, Select, Stack } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { can } from "../../lib/features";
import { cabinet, dateShort } from "../../lib/practice";
import { RequestKey } from "../stock2/fields";
import { MedicalDisclosure } from "./disclosure";
import { readHealth } from "./health-data";
import { saveHealth, saveObservation } from "./health-actions";

export async function HealthWarning({ clientId }: { clientId: string }) {
  const h = await cabinet((sql) => readHealth(sql, clientId));
  if (!h) return null;
  const entries = [
    ["Противопоказания", h.contraindications],
    ["Аллергии", h.allergies],
    ["Лекарства", h.medications],
    ["Особенности здоровья", h.conditions],
  ].filter(([, v]) => v);
  if (h.reviewed && !entries.length) return null;
  // Пустая анкета — не тревога, а напоминание: одна тихая строка вместо жёлтой плашки (K, круг 8).
  if (!entries.length) return (
    <div data-medical="warning">
      <p className="health-line"><Icon name="shield" /><span>Анкета здоровья ещё не заполнена</span>
        <a href={`/cabinet/clients/${clientId}#medical-health`}>Заполнить</a></p>
    </div>
  );
  return (
    <div data-medical="warning">
      <Banner tone="warn" icon="shield">
        <strong>{h.reviewed ? "Перед процедурой" : "Анкета здоровья ещё не заполнена"}</strong>
        {entries.map(([label, value]) => (
          <div key={label}>
            {label} · {value}
          </div>
        ))}
        <a href={`/cabinet/clients/${clientId}#medical-health`}>Открыть анкету</a>
      </Banner>
    </div>
  );
}

export async function HealthCard({ clientId, date }: { clientId: string; date: string }) {
  const h = await cabinet((sql) => readHealth(sql, clientId));
  if (!h) return null;
  return (
    <MedicalDisclosure id="medical-health" summary="Анкета здоровья" icon="shield">
      <Stack>
        <p className="small muted">
          {h.reviewed ? "Анкета обновлена " + dateShort(h.reviewed) : "Анкета ещё не заполнена"}
        </p>
        <MutationForm
          save={saveHealth.bind(null, clientId)}
          submit="Сохранить анкету"
          done="Анкета сохранена"
        >
          <input type="hidden" name="revision" value={h.revision ?? ""} />
          <input type="hidden" name="originalContra" value={h.contraindications} />
          {(
            [
              ["Аллергии", "allergies"],
              ["Принимаемые лекарства", "medications"],
              ["Особенности здоровья", "conditions"],
              ["Противопоказания по анкете", "contraindications"],
            ] as const
          ).map(([label, name]) => (
            <Field key={name} label={label}>
              <textarea name={name} defaultValue={h[name] ?? ""} maxLength={1000} />
            </Field>
          ))}
        </MutationForm>
        {(await can("batchReactions")) && <Observations clientId={clientId} date={date} />}
      </Stack>
    </MedicalDisclosure>
  );
}

async function Observations({ clientId, date }: { clientId: string; date: string }) {
  const { uses, notes } = await cabinet(async (sql) => ({
    uses: await sql<
      { id: string; label: string; day: string }[]
    >`select m.id,p.name || ' · ' || b.series as label,m.recorded_on::text as day
      from glow.stock_movements m join glow.batches b on b.id=m.batch_id join glow.products p on p.id=b.product_id
      where m.client_id=${clientId} and m.visit_id is not null and m.quantity_milli<0 and m.reversal_of is null
        and not exists(select from glow.stock_movements r where r.reversal_of=m.id)
      order by m.recorded_on desc,m.id`,
    notes: await sql<
      { id: string; note: string; label: string; day: string; reversed: boolean }[]
    >`select r.id,r.note,r.observed_on::text as day,
      p.name || ' · ' || b.series as label,exists(select from glow.stock_movements x where x.reversal_of=m.id) as reversed
      from glow.stock2_reactions r join glow.stock_movements m on m.id=r.movement_id join glow.batches b on b.id=m.batch_id
      join glow.products p on p.id=b.product_id where m.client_id=${clientId} order by r.observed_on desc,r.id`,
  }));
  return (
    <Disclosure summary={`Наблюдения по партиям · ${notes.length}`} quiet>
      <Stack>
        {notes.map((n) => (
          <p key={n.id}>
            <strong>{n.label}</strong> · {dateShort(n.day)}
            <br />
            {n.note}
            {n.reversed && " · Списание отменено"}
          </p>
        ))}
        {uses.length ? (
          <MutationForm
            save={saveObservation.bind(null, clientId)}
            submit="Записать наблюдение"
            done="Наблюдение сохранено"
          >
            <RequestKey />
            <Field label="Препарат и партия на приёме">
              <Select name="movement" required>
                {uses.map((u) => (
                  <option key={u.id} value={u.id}>
                    {dateShort(u.day)} · {u.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Input label="Дата наблюдения" type="date" name="day" max={date} defaultValue={date} required />
            <Field label="Что наблюдали">
              <textarea name="note" maxLength={1000} required />
            </Field>
          </MutationForm>
        ) : (
          <p className="small muted">Для наблюдения нужен приём с расходом препарата.</p>
        )}
      </Stack>
    </Disclosure>
  );
}
