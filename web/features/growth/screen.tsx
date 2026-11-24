import { notFound, redirect } from "next/navigation";
import { ActionLink, Empty, Icon, PageHeader, Section, type IconName } from "../../components/ui";
import { accessFor, can } from "../../lib/features";
import { hadSession, inCabinet } from "../../lib/session";
import { dateText } from "../../lib/dates";
import { readCabinetPolicy } from "../../lib/admin-cabinet";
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
    const { tier, flags, service_name, owner_contact } = await readCabinetPolicy(sql);
    return {
      serviceName: service_name || "Glow Data", ownerContact: owner_contact || "",
      start: accessFor("growthStart", tier, flags) === "open",
      share: accessFor("growthShare", tier, flags) === "open",
      tools: accessFor("growthTools", tier, flags) === "open",
    };
  });
  if (!access) redirect(await hadSession() ? "/login?expired=1" : "/login");
  if (!access.start && !access.share && !access.tools) notFound();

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
    <Section title="Сообщение" className="growth-editor" description={`Сообщение увидит команда ${access.serviceName}. Не указывайте данные клиенток.`}>
      <FeedbackForm />
      {access.ownerContact && <p className="small muted">Другой способ связи с разработчиком · {access.ownerContact}</p>}
    </Section>
  </div>;
  if (current) notFound();

  /* Главная (перестройка 24.11, круг 5 критиков: «три карточки по 1–3 кнопки, ниже пустота»): один список строк,
     как в «Настройках» — значок, название, одна строка пояснения, шеврон. Адреса и проверки доступа прежние. */
  const tools: { href: string; icon: IconName; label: string; hint: string }[] = [
    ...(access.start ? [{ href: root + "/import", icon: "clients" as const, label: "Импорт клиентов", hint: "Имя и телефон, до 100 строк" }] : []),
    ...(access.tools ? [{ href: root + "/archive", icon: "eye-off" as const, label: "Архив клиентов", hint: "Можно вернуть в список" }] : []),
    ...(access.share ? [
      { href: root + "/windows", icon: "today" as const, label: "Свободные окна", hint: "Сторис на ближайшие 7 дней" },
      { href: root + "/price", icon: "tag" as const, label: "Прайс", hint: "Картинка с услугами и ценами" },
    ] : []),
    ...(access.tools ? [
      { href: root + "/new", icon: "sparkle" as const, label: "Что нового", hint: "Изменения в кабинете" },
      { href: root + "/feedback", icon: "send" as const, label: "Написать разработчику", hint: "Ошибка или идея" },
    ] : []),
  ];
  return <div className="page growth-page">
    <PageHeader actions={search} title="Инструменты кабинета" back="/cabinet/settings" backLabel="Настройки" />
    <nav className="card card-flush growth-menu" aria-label="Инструменты кабинета">
      <ul>{tools.map(tool => <li key={tool.href}>
        <a href={tool.href} className="growth-menu-row">
          <span className="growth-menu-icon"><Icon name={tool.icon} /></span>
          <span className="growth-menu-text"><b>{tool.label}</b><small>{tool.hint}</small></span>
          <Icon name="chevron-right" className="growth-menu-chev" />
        </a>
      </li>)}</ul>
    </nav>
  </div>;
}
