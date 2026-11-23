import { notFound, redirect } from "next/navigation";
import { ActionLink, Empty, PageHeader, Section } from "../../components/ui";
import { can } from "../../lib/features";
import { hadSession, inCabinet } from "../../lib/session";
import { ImportForm } from "./import-form";
import { pricePoster, windowsPoster } from "./share-data";
import { SharePreview } from "./share-preview";
import "./growth.css";

const root = "/cabinet/growth";

export async function GrowthPage({ params }: { params: Promise<{ section?: string[] }> }) {
  const { section = [] } = await params;
  if (section.length > 1) notFound();
  const access = await inCabinet(async sql => ({
    start: await can("growthStart", sql),
    share: await can("growthShare", sql),
    tools: await can("growthTools", sql),
  }));
  if (!access) redirect(await hadSession() ? "/login?expired=1" : "/login");
  if (!Object.values(access).some(Boolean)) notFound();

  const current = section[0];
  if (current === "import" && access.start) return <div className="page growth-page">
    <PageHeader title="Импорт клиентов" back={root} backLabel="Инструменты кабинета" />
    <Section title="Вставить список"><ImportForm /></Section>
  </div>;
  if ((current === "windows" || current === "price") && access.share) {
    const poster = await inCabinet(async sql => {
      if (!await can("growthShare", sql)) return null;
      return current === "windows" ? windowsPoster(sql) : pricePoster(sql);
    });
    if (!poster) notFound();
    const windows = poster.kind === "windows";
    return <div className="page growth-page">
      <PageHeader title={poster.title.replace("\n", " ")} back={root} backLabel="Инструменты кабинета" />
      <Section title="Картинка для публикации" description={windows ? "Ближайшие семь дней, окна от 30 минут" : "Услуги с действующими ценами"}>
        {poster.rows.length ? <SharePreview poster={poster} /> : <Empty title={poster.empty}
          action={<ActionLink href={windows ? "/cabinet/settings#settings-schedule" : "/cabinet/settings/services"}>
            {windows ? "Настроить график" : "Открыть услуги"}
          </ActionLink>} />}
      </Section>
    </div>;
  }
  if (current) notFound();

  return <div className="page growth-page">
    <PageHeader title="Инструменты кабинета" back="/cabinet/settings" backLabel="Настройки" />
    {access.start && <Section title="Быстрый старт">
      <ActionLink href={root + "/import"} icon="clients">Импорт клиентов</ActionLink>
    </Section>}
    {access.share && <Section title="Картинки для публикаций">
      <div className="growth-actions">
        <ActionLink href={root + "/windows"} icon="today">Свободные окна</ActionLink>
        <ActionLink href={root + "/price"} icon="download">Прайс</ActionLink>
      </div>
    </Section>}
  </div>;
}
