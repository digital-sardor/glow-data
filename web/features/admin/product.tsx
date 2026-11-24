import { Disclosure, Empty, PageHeader, Section } from "../../components/ui";
import { KpiStrip, Shares } from "../../components/ui/insight";
import { features, type FeatureKey } from "../../lib/features";
import { readAdmin } from "./data";
import { Frame } from "./parts";
import { Activation } from "./overview";
import { day, type Product, type Overview } from "./model";
const title = (key: string) => features[key as FeatureKey]?.title || key;
function Cohorts({ cells }: { cells: Product["cohorts"] }) {
  const weeks = new Map<string, Map<number, Product["cohorts"][number]>>();
  for (const cell of cells) {
    if (!weeks.has(cell.cohort)) weeks.set(cell.cohort, new Map());
    weeks.get(cell.cohort)!.set(cell.age, cell);
  }
  if (!cells.length) return <Empty title="Пока нет кабинетов с известной датой регистрации" />;
  // Первые 9 недель после регистрации: дальше когорты редеют, а матрица уходила за край экрана (круг 1 критиков).
  const columns = Array.from({ length: Math.min(9, Math.max(...cells.map((c) => c.age)) + 1) }, (_, i) => i);
  return (
    <div className="cohort-wrap">
      <table className="cohort" aria-label="Удержание по неделям регистрации">
        <thead>
          <tr>
            <th scope="col">Регистрация</th>
            {columns.map((i) => (
              <th key={i} scope="col">
                {i + 1} нед.
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from(weeks)
            .reverse()
            .map(([week, row]) => (
              <tr key={week}>
                <th scope="row">
                  {day(week, true)} · {row.get(0)?.size}
                </th>
                {columns.map((i) => {
                  const cell = row.get(i);
                  if (!cell) return <td key={i} aria-label="Неделя впереди" />;
                  const pct = Math.round((100 * cell.active) / cell.size),
                    level = pct >= 90 ? 5 : pct >= 75 ? 4 : pct >= 60 ? 3 : pct >= 40 ? 2 : 1;
                  return (
                    <td
                      key={i}
                      data-l={level}
                      title={cell.active + " из " + cell.size + (cell.incomplete ? " · неполная неделя" : "")}
                    >
                      {pct}
                      {cell.incomplete ? "*" : ""}
                    </td>
                  );
                })}
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
export async function ProductScreen() {
  const [p, ov] = await Promise.all([readAdmin<Product>("product"), readAdmin<Overview>("overview")]);
  const measured = new Set(p.features.map((f) => f.feature));
  const unknown = Object.keys(features).filter((f) => !measured.has(f));
  return (
    <Frame section="product">
      <PageHeader title="Продукт" subtitle="Как кабинеты начинают работать, возвращаются и пользуются функциями" />
      <KpiStrip
        label="Платформа"
        items={[
          { label: "Кабинеты", value: p.cabinets },
          { label: "Закрытые приёмы", value: p.visits },
          { label: "Фото в хранилище", value: p.photos },
          { label: "Переходы с базовой на Pro", value: p.upgrades },
        ]}
      />
      <div className="adm-cols">
        <Section title="Функции за 30 дней" icon="bars" description={"Доля от всех кабинетов · " + p.cabinets}>
          {p.cabinets ? (
            <Shares
              label="Использование функций"
              rows={p.features
                .filter((f) => f.cabinets > 0)
                .sort((a, b) => b.cabinets - a.cabinets || title(a.feature).localeCompare(title(b.feature), "ru"))
                .map((f) => ({
                  key: f.feature,
                  label: title(f.feature) + " · " + f.cabinets,
                  value: Math.round((100 * f.cabinets) / p.cabinets),
                }))}
            />
          ) : (
            <Empty title="Пока нет кабинетов для расчёта" />
          )}
          {/* Функции, которыми за 30 дней не пользовался никто, — одной строкой под раскрытием: двадцать нулевых полос не дают увидеть главное. */}
          {p.features.some((f) => f.cabinets === 0) && (
            <Disclosure quiet summary={"Никто не пользовался · " + p.features.filter((f) => f.cabinets === 0).length}>
              <p className="small muted">
                {p.features
                  .filter((f) => f.cabinets === 0)
                  .map((f) => title(f.feature))
                  .join(", ")}
              </p>
            </Disclosure>
          )}
          <Disclosure quiet summary={"Не измеряется · " + unknown.length}>
            <p className="small muted">{unknown.map((k) => title(k)).join(", ")}</p>
          </Disclosure>
        </Section>
        <Section title="Активация" icon="plan">
          <Activation f={ov.funnel} />
        </Section>
      </div>
      <Section
        title="Удержание по неделям регистрации"
        icon="heat"
        description="В строке — начало недели и число регистраций. В ячейке — процент активных кабинетов. Звёздочкой отмечена неполная неделя."
      >
        <Cohorts cells={p.cohorts} />
      </Section>
    </Frame>
  );
}
