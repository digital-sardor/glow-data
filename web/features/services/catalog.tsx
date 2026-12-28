import { editVersion } from "../../lib/edit-version";
import { ServiceAngleSettings } from "../medical/service-angles";
import { FeatureGate } from "../tier/gate";
import { ExtraSettings } from "./templates";
import { notFound } from "next/navigation";
import {
  ActionLink,
  Disclosure,
  Empty,
  Field,
  Input,
  MoneyInput,
  PageHeader,
  Row,
  Section,
  Select,
} from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { can } from "../../lib/features";
import { cabinet, money, requireId } from "../../lib/practice";
import { addStarterSet, saveService } from "./actions";
import { readServices } from "./index";
import { catalogPath } from "./catalog-values";
import { NormInput } from "./fields";
import "../../components/ui/v9.css";
import "./services.css";

export async function CatalogLink() {
  const [{ count }] = await cabinet((sql) => sql`select count(*)::int as count from glow.services`);
  return (
    <Section title="Услуги" icon="tag" description={`В прайсе: ${count}`}>
      <ActionLink href={catalogPath} icon="chevron-right">
        Открыть прайс
      </ActionLink>
    </Section>
  );
}

function SpecialitySelect({ welcome = false }: { welcome?: boolean }) {
  return (
    <Field label={welcome ? "Стартовый прайс" : "Специализация"}>
      <Select name={welcome ? "starterSpeciality" : "speciality"} defaultValue={welcome ? "" : "injections"}>
        {welcome && <option value="">Заполню прайс позже</option>}
        <option value="injections">Инъекции</option>
        <option value="devices">Аппаратная косметология</option>
        <option value="care">Уход</option>
      </Select>
    </Field>
  );
}

export function StarterSet() {
  return (
    <Disclosure summary="Набор услуг по специализации" icon="sparkle">
      <MutationForm save={addStarterSet} submit="Добавить услуги" done="Услуги добавлены">
        <SpecialitySelect />
        <p className="field-hint">Добавятся названия услуг. Свои цены и длительность можно указать в прайсе.</p>
      </MutationForm>
    </Disclosure>
  );
}
export function WelcomeServices() {
  return <SpecialitySelect welcome />;
}

export async function ServicesPage({ searchParams }: { searchParams: Promise<{ service?: string }> }) {
  if (!(await can("services"))) notFound();
  const { service } = await searchParams;
  const id = service && service !== "new" ? requireId(service) : undefined;
  const passport = await can("servicePassport");
  const { rows, products } = await cabinet(async (sql) => ({
    rows: await readServices(sql, id),
    products:
      service && passport
        ? await sql<
            { id: string; name: string; unit: string }[]
          >`select id,name,unit from glow.products order by name`
        : [],
  }));
  const item = id ? rows[0] : undefined;
  if (id && !item) notFound();
  if (!service)
    return (
      <div className="page service-catalog">
        <PageHeader
          title="Услуги"
          back="/cabinet/settings"
          backLabel="Настройки"
          actions={<>
            {await can("growthShare") && <ActionLink href="/cabinet/growth/price" size="sm">Скачать прайс</ActionLink>}
            <ActionLink href={catalogPath + "?service=new"} icon="plus" variant="primary">Добавить услугу</ActionLink>
          </>}
        />
        <Section title="Прайс" icon="tag">
          {rows.length ? (
            <div className="price-list">
              {rows.map((row) => (
                <a className="price-row" key={row.id} href={catalogPath + "?service=" + row.id}>
                  <span className="price-name">
                    <b>{row.name}</b>
                    <small>{row.minutes ? row.minutes + " мин" : "Длительность не задана"}</small>
                  </span>
                  <span className="price-extra">{passport && row.product}</span>
                  <span className="price-extra">
                    {passport &&
                      row.repeat_from_days &&
                      `Повтор через ${row.repeat_from_days}–${row.repeat_to_days} дн.`}
                  </span>
                  <span className="price-cost">{row.price_sum === null ? "Без цены" : money(row.price_sum)}</span>
                </a>
              ))}
            </div>
          ) : (
            <Empty title="В прайсе пока пусто">Добавьте услугу или выберите готовый набор ниже.</Empty>
          )}
        </Section>
        <StarterSet />
      </div>
    );
  return (
    <div className="page service-editor">
      <PageHeader title={item?.name ?? "Новая услуга"} back={catalogPath} backLabel="К прайсу" />
      <MutationForm
        key={item ? editVersion(item) : "new"}
        save={saveService.bind(null, item ? editVersion(item) : null)}
        submit="Сохранить услугу"
        variant="primary"
        done="Услуга сохранена"
      >
        <input type="hidden" name="id" value={item?.id ?? ""} />
        <div className="cols">
          <div className="col">
            <Section title="Цена и время" icon="cash">
              <Input label="Название услуги" name="name" maxLength={160} required defaultValue={item?.name} />
              <Row>
                <MoneyInput label="Разовая цена" name="price" defaultValue={item?.price_sum ?? ""} />
                <Input
                  label="Длительность, мин"
                  name="minutes"
                  type="number"
                  min={1}
                  max={1440}
                  defaultValue={item?.minutes ?? ""}
                />
              </Row>
              {passport && (
                <Input
                  label="Запас после приёма, мин"
                  name="buffer"
                  type="number"
                  min={0}
                  max={1440}
                  defaultValue={item?.buffer_minutes ?? ""}
                />
              )}
            </Section>
            {passport && (
              <Section title="Препарат и норма" icon="syringe">
                <NormInput products={products} item={item} />
              </Section>
            )}
          </div>
          {passport && (
            <div className="col">
              <input type="hidden" name="passport" value="1" />
              <Section title="Повтор и курс" icon="course">
                <Row>
                  <Input
                    label="Повтор через, от дней"
                    type="number"
                    name="repeatFrom"
                    min={1}
                    max={3650}
                    defaultValue={item?.repeat_from_days ?? ""}
                  />
                  <Input
                    label="До дней"
                    type="number"
                    name="repeatTo"
                    min={1}
                    max={3650}
                    defaultValue={item?.repeat_to_days ?? ""}
                  />
                </Row>
                <Row>
                  <Input
                    label="Процедур в курсе"
                    type="number"
                    name="courseCount"
                    min={2}
                    max={100}
                    defaultValue={item?.course_count ?? ""}
                  />
                  <Input
                    label="Интервал в курсе, дней"
                    type="number"
                    name="interval"
                    min={1}
                    max={3650}
                    defaultValue={item?.interval_days ?? ""}
                  />
                </Row>
                <MoneyInput
                  label="Цена одной процедуры в курсе"
                  name="coursePrice"
                  defaultValue={item?.course_price_sum ?? ""}
                />
                <Input
                  label="Контрольный визит через, дней"
                  type="number"
                  name="control"
                  min={1}
                  max={3650}
                  defaultValue={item?.control_days ?? ""}
                />
              </Section>
              <Section title="Памятки клиентке" icon="agreement">
                <Field label="Перед процедурой">
                  <textarea name="before" maxLength={1000} defaultValue={item?.before_note ?? ""} />
                </Field>
                <Field label="После процедуры">
                  <textarea name="after" maxLength={1000} defaultValue={item?.after_note ?? ""} />
                </Field>
              </Section>
            </div>
          )}
        </div>
      </MutationForm>
      {item && <ServiceAngleSettings serviceId={item.id} />}
      {item && !passport && (
        <FeatureGate
          feature="servicePassport"
          preview={async () => {
            const [row] = await cabinet(
              (sql) =>
                sql`select count(distinct visit_id)::int as count from glow.charges where service_id=${item.id}`,
            );
            return { label: "Приёмов с этой услугой", value: row.count };
          }}
        >
          {null}
        </FeatureGate>
      )}
      {item && <ExtraSettings id={item.id} />}
    </div>
  );
}
