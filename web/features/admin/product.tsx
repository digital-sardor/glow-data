import { ActionLink, Disclosure, Empty, Input, PageHeader, Section, Tag } from "../../components/ui";
import { KpiStrip, Shares } from "../../components/ui/insight";
import { features, type FeatureKey } from "../../lib/features";
import { readDashboard } from "./data";
import { AdminForm } from "./form";
import { Frame, Hidden, ListRow, Pick, TextBox, Views } from "./parts";
import { WeekTwo } from "./owner-insights";
import { isPaying } from "./owner-metrics";
import { today } from "./model";
import { Activation } from "./overview";
import { cabinetLabels, cabinetUrl, day, ideaStates, type Cabinet, type Product, type Journey, type Overview, type Billing, money } from "./model";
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
            .slice(0, 10) // последние 10 недель регистрации: старые когорты почти не меняются, а таблица растягивалась на экран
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
const percent = (n:number, base:number) => base ? Math.round(100*n/base).toLocaleString("ru-RU")+" %" : "—";
function JourneyReport({ stats, billing, overview }: { stats: Journey; billing: Billing; overview: Overview }) {
  const j = stats;
  const metrics = overview.metrics;
  const paid = billing.subscriptions.filter(isPaying);
  const stages = [
    ["Добавили клиента", j.first_clients],
    ["Создали запись", j.bookings],
    ["Закрыли приём", j.completed],
    ["Продолжили работу после приёма", j.repeated],
    ["Перешли с Базовой на Pro", j.upgraded],
  ] as const;
  const retention = [[1,j.day1,j.base1],[7,j.day7,j.base7],[30,j.day30,j.base30]] as const;
  return <>
    <KpiStrip label="Ключевые показатели продукта" items={[
      { label:"До первого приёма", value:j.median_days == null ? "—" : j.median_days === 0 ? "В тот же день" : j.median_days + " дн.", note:"Медиана · всего "+j.completed },
      { label:"Из пробного в оплату", value:percent(j.converted,j.trials), note:j.trials ? j.converted+" из "+j.trials+" · за 30 дней" : "Нет завершённых периодов" },
      { label:"Доход на подписку", value:paid.length ? money(Math.round(metrics.mrr_sum/paid.length)) : "—", note:"В месяц · с известной ценой" },
      { label:"Отток за месяц", value:percent(billing.churn.cancelled,billing.churn.base), note:billing.churn.base ? billing.churn.cancelled+" из "+billing.churn.base+" на начало месяца" : "Нет базы на начало месяца" },
    ]}/>
    <div className="adm-cols adm-cols-even journey-grid">
      <Section title="Активация" icon="plan" description={`С датой регистрации — ${j.registered}. Действия за всё время считаются независимо.`}>
        <ul className="journey-stats">{stages.map(([title,n])=><li key={title}>
          <span>{title}</span><strong>{percent(n,j.registered)}</strong>
          <small>{n} из {j.registered}</small>
          <div aria-hidden="true"><i style={{width:(j.registered ? 100*n/j.registered : 0)+"%"}} /></div>
        </li>)}</ul>
      </Section>
      <Section title="Возврат в кабинет" icon="heat" description="Активность в конкретный день после регистрации. Неполные дни исключены.">
        <ul className="journey-stats">{retention.map(([day,n,base])=><li key={day}>
          <span>Через {day} {day===1?"день":"дней"}</span><strong>{percent(n,base)}</strong>
          <small>{base ? n+" из "+base : "Данных пока нет"}</small>
          <div aria-hidden="true"><i style={{width:(base ? 100*n/base : 0)+"%"}} /></div>
        </li>)}</ul>
      </Section>
    </div>
    <Disclosure quiet summary="Как считаются показатели">
      <div className="stack small">
        <p>Даты по Ташкенту. Первый приём считаем по дню создания визита. Повторная работа — активность в любой следующий день. В активность входят вход, клиент, запись, визит, фото или обращение. Переход на Pro учитываем один раз на кабинет по журналу, независимо от оплаты.</p>
        <p>Для пробного периода берём первый известный старт из приглашения или журнала. Из {j.trials} кабинетов с полными 30 днями у {j.converted} есть оплата в первые 30 дней без последующей отмены.</p>
        <p>Месячный доход {money(metrics.mrr_sum)} делим на число платящих кабинетов ({paid.length}). Отток — отменившие подписку в этом месяце среди плативших до его начала. Прочерк означает отсутствие базы расчёта.</p>
      </div>
    </Disclosure>
  </>;
}

export async function ProductScreen({ params }: { params: { feature?: string; idea?: string; view?: string } }) {
  const growth = params.view === "growth";
  const reports = growth ? await readDashboard("product","overview","cabinets","payments")
    : await readDashboard("product","cabinets");
  const {product:p,cabinets}=reports;
  const ov="overview" in reports ? reports.overview as Overview : null;
  const billing="payments" in reports ? reports.payments as Billing : null;
  const labels = cabinetLabels(cabinets);
  const byId = new Map(cabinets.map(c => [c.cabinet_id, c]));
  const usage = p.usage.filter(row => !params.feature || row.features.includes(params.feature));
  const idea = p.ideas.find(row => row.id === params.idea);
  const measured = new Set(p.features.map((f) => f.feature));
  const unknown = Object.keys(features).filter((f) => !measured.has(f));
  const view = params.view === "growth" ? "growth" : "use";
  return (
    <Frame section="product">
      <PageHeader title="Продукт" subtitle="Как кабинеты начинают работать, возвращаются и пользуются функциями">
        <Views label="Разделы продукта" current={view} links={[
          { key: "use", name: "Использование", href: "/admin/product" },
          { key: "growth", name: "Активация и удержание", href: "/admin/product?view=growth" },
        ]} />
      </PageHeader>
      {view === "use" ? <>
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
        <Section title="Кто чем пользуется" icon="table" count={usage.length}
          description="Сохранённые действия за 30 дней, без деталей приёмов.">
          <form className="adm-journal-filters" method="get">
            <Pick name="feature" label="Функция" value={params.feature}
              values={{ "": "Все измеряемые", ...Object.fromEntries(p.features.map(item => [item.feature, title(item.feature)])) }} />
            <button type="submit" className="btn">Показать</button>
          </form>
          {!usage.length && <Empty title="Действий за 30 дней нет" />}
          <ul className="list">{usage.slice(0, 8).map(row => {
            const cabinet = byId.get(row.cabinet_id);
            return <ListRow key={row.cabinet_id} title={cabinet ? labels.label(cabinet) : "Кабинет"}
              href={cabinetUrl(row.cabinet_id)} sub={row.features.map(title).join(" · ")} />;
          })}</ul>
          {usage.length > 8 && <Disclosure quiet summary={"Ещё " + (usage.length - 8)}><ul className="list">
            {usage.slice(8).map(row => {
              const cabinet = byId.get(row.cabinet_id);
              return <ListRow key={row.cabinet_id} title={cabinet ? labels.label(cabinet) : "Кабинет"}
                href={cabinetUrl(row.cabinet_id)} sub={row.features.map(title).join(" · ")} />;
            })}
          </ul></Disclosure>}
        </Section>
        <div className="admin-stack">
          <Section title="О чём просят" icon="send">
            {p.topics.length ? <ul className="list">{p.topics.map(row => <ListRow key={row.tag} title={row.tag}
              end={"Просили " + row.count + " " + (row.count % 10 >= 2 && row.count % 10 <= 4 && (row.count % 100 < 12 || row.count % 100 > 14) ? "раза" : "раз")} href={"/admin/inbox?tag=" + encodeURIComponent(row.tag)} />)}</ul> :
              <Empty title="У сообщений пока нет меток" />}
          </Section>
          <Section title="Идеи" icon="sparkle" action={<ActionLink href="/admin/product?idea=new#ideas" size="sm">Новая идея</ActionLink>} id="ideas">
            {(idea || params.idea === "new") && <AdminForm op="idea" label="Сохранить идею" create={!idea} key={params.idea}>
              {idea && <Hidden name="id" value={idea.id} />}
              <Input name="title" label="Название идеи" maxLength={200} defaultValue={idea?.title} required />
              <Pick name="status" label="Статус идеи" values={ideaStates} value={idea?.status ?? "new"} />
              <TextBox name="note" label="Что нужно сделать" value={idea?.note} />
            </AdminForm>}
            {!p.ideas.length && !idea && params.idea !== "new" && <p className="small muted">Идей пока нет. Запишите первую, когда клиент попросит то, чего нет.</p>}
            <ul className="list">{p.ideas.map(row => <ListRow key={row.id} title={row.title} href={"/admin/product?idea=" + row.id + "#ideas"}
              end={<Tag>{ideaStates[row.status]}</Tag>} />)}</ul>
          </Section>
        </div>
      </div>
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
      </> : <>
        <WeekTwo rows={cabinets} date={today()} />
        {ov && billing && p.journey ? <JourneyReport stats={p.journey} billing={billing} overview={ov}/>
          : ov && <Section title="Активация" icon="plan"><Activation f={ov.funnel}/></Section>}
      <Section
        title="Удержание по неделям регистрации"
        icon="heat"
        description="Последние 10 недель. В строке — начало недели и число регистраций. В ячейке — процент активных кабинетов. Звёздочкой отмечена неполная неделя."
      >
        <Cohorts cells={p.cohorts} />
      </Section>
      </>}
    </Frame>
  );
}
