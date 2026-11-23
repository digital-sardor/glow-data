import { notFound, redirect } from "next/navigation";
import { ActionLink, Empty, Icon, PageHeader, Section } from "../../components/ui";
import { accessFor, can } from "../../lib/features";
import { hadSession, inCabinet } from "../../lib/session";
import { dateText } from "../../lib/dates";
import { readTier } from "../tier/data";
import { archiveEntries } from "./archive-data";
import { FeedbackForm } from "./feedback-form";
import { ImportForm } from "./import-form";
import { GrowthSearchButton } from "./launcher";
import { ReleaseNotes } from "./release-notes";
import { pricePoster, windowsPoster } from "./share-data";
import { SharePreview } from "./share-preview";
import "./growth.css";

const root = "/cabinet/growth";

export async function GrowthPage({ params }: { params: Promise<{ section?: string[] }> }) {
  const { section = [] } = await params;
  if (section.length > 1) notFound();
  const access = await inCabinet(async sql => {
    const tier = await readTier(sql);
    return {
      start: accessFor("growthStart", tier) === "open",
      share: accessFor("growthShare", tier) === "open",
      tools: accessFor("growthTools", tier) === "open",
    };
  });
  if (!access) redirect(await hadSession() ? "/login?expired=1" : "/login");
  if (!Object.values(access).some(Boolean)) notFound();

  const search = access.start ? <span className="only-narrow"><GrowthSearchButton /></span> : undefined;
  const current = section[0];
  if (current === "import" && access.start) return <div className="page growth-page">
    <PageHeader actions={search} title="Импорт клиентов" back={root} backLabel="Инструменты кабинета" />
    <Section title="Вставить список" className="growth-editor"><ImportForm /></Section>
  </div>;
  if ((current === "windows" || current === "price") && access.share) {
    const poster = await inCabinet(async sql => {
      if (!await can("growthShare", sql)) return null;
      return current === "windows" ? windowsPoster(sql) : pricePoster(sql);
    });
    if (!poster) notFound();
    const windows = poster.kind === "windows";
    return <div className="page growth-page">
      <PageHeader actions={search} title={poster.title.replace("\n", " ")} back={root} backLabel="Инструменты кабинета" />
      <Section title="Картинка для публикации" className="growth-export" description={windows ? "Ближайшие семь дней, окна от 30 минут" : "Услуги с действующими ценами"}>
        {poster.rows.length ? <SharePreview poster={poster} /> : <Empty title={poster.empty}
          action={<ActionLink href={windows ? "/cabinet/settings#settings-schedule" : "/cabinet/settings/services"}>
            {windows ? "Настроить график" : "Открыть услуги"}
          </ActionLink>} />}
      </Section>
    </div>;
  }
  if (current === "archive" && access.tools) {
    const entries = await inCabinet(async sql => await can("growthTools", sql) ? archiveEntries(sql) : null);
    if (!entries) notFound();
    return <div className="page growth-page">
      <PageHeader actions={search} title="Архив клиентов" back="/cabinet/clients" backLabel="Клиенты" />
      <Section title="В архиве" count={entries.length} description="В карточке можно вернуть клиента в активный список.">
        {!entries.length ? <Empty title="Архив пока пуст" icon="clients" /> : <ul className="list">
          {entries.map(entry => <li key={entry.id}>
            <a href={`/cabinet/clients/${entry.id}`} className="lrow growth-record">
              <span className="lrow-main"><b>{entry.name}</b><small className="lrow-sub">В архиве с {dateText(entry.day)}</small></span>
              <Icon name="chevron-right" />
            </a>
          </li>)}
        </ul>}
      </Section>
    </div>;
  }
  if (current === "new" && access.tools) return <div className="page growth-page">
    <PageHeader actions={search} title="Что нового" back={root} backLabel="Инструменты кабинета" />
    <ReleaseNotes />
  </div>;
  if (current === "feedback" && access.tools) return <div className="page growth-page">
    <PageHeader actions={search} title="Написать разработчику" back={root} backLabel="Инструменты кабинета" />
    <Section title="Сообщение" className="growth-editor" description="Запись останется в этом кабинете. Автоматической отправки нет.">
      <FeedbackForm />
    </Section>
  </div>;
  if (current) notFound();

  return <div className="page growth-page">
    <PageHeader actions={search} title="Инструменты кабинета" back="/cabinet/settings" backLabel="Настройки" />
    {access.start && <Section title="Быстрый старт">
      <ActionLink href={root + "/import"} icon="clients">Импорт клиентов</ActionLink>
    </Section>}
    {access.share && <Section title="Картинки для публикаций">
      <div className="growth-actions">
        <ActionLink href={root + "/windows"} icon="today">Свободные окна</ActionLink>
        <ActionLink href={root + "/price"} icon="download">Прайс</ActionLink>
      </div>
    </Section>}
    {access.tools && <Section title="Кабинет">
      <div className="growth-actions">
        <ActionLink href={root + "/archive"} icon="clients">Архив клиентов</ActionLink>
        <ActionLink href={root + "/new"} icon="sparkle">Что нового</ActionLink>
        <ActionLink href={root + "/feedback"}>Написать разработчику</ActionLink>
      </div>
    </Section>}
  </div>;
}
