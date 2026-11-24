import { Section } from "../../components/ui";
import { accessFor, type FeatureKey } from "../../lib/features";
import { cabinet } from "../../lib/practice";
import { readCabinetPolicy } from "../../lib/admin-cabinet";

const changes: { feature: FeatureKey; title: string; body: string }[] = [
  { feature: "growthStart", title: "Быстрый старт", body: "Вставьте список клиентов за один раз. Поиск по кабинету открывает клиентов, записи, услуги и препараты." },
  { feature: "growthShare", title: "Картинки для публикаций", body: "Скачайте действующий прайс или свободные окна на ближайшие семь дней." },
  { feature: "growthTools", title: "Архив клиентов", body: "Уберите неактивную карточку из списка. Визиты и расчёты останутся в истории." },
  { feature: "services", title: "Услуги", body: "Ведите прайс и используйте готовые данные услуги при записи." },
  { feature: "schedule", title: "Рабочие часы", body: "Настройте дни и часы работы, выходные и отпуск." },
  { feature: "stock2", title: "Дробный расход", body: "Записывайте расход в долях единицы, например в миллилитрах." },
  { feature: "retention", title: "Вернуть клиентов", body: "Посмотрите, кому пора на повторный визит, и откройте черновик сообщения." },
  { feature: "expenses", title: "Расходы кабинета", body: "Записывайте разовые и повторяющиеся расходы." },
  { feature: "dayplan", title: "План дня", body: "На «Сегодня» видно, кому напомнить и что подготовить." },
];

export async function ReleaseNotes() {
  const visible = await cabinet(async sql => {
    const news = await sql<{ id: string; title: string; body: string }[]>`select id,title,body from glow.panel_news()`;
    if (news.length) return news;
    const { tier, flags } = await readCabinetPolicy(sql);
    return changes.filter(change => accessFor(change.feature, tier, flags) === "open")
      .map(change => ({ id: change.feature, title: change.title, body: change.body }));
  });
  return <Section title="Последнее обновление">
    <ul className="list growth-news">
      {visible.map(change => <li className="growth-news-row" key={change.id}>
        <b>{change.title}</b>
        <p className="small muted growth-news-body">{change.body}</p>
      </li>)}
    </ul>
  </Section>;
}
