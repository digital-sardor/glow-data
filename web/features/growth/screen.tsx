import { notFound, redirect } from "next/navigation";
import { ActionLink, PageHeader, Section } from "../../components/ui";
import { can } from "../../lib/features";
import { hadSession, inCabinet } from "../../lib/session";
import { ImportForm } from "./import-form";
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
  if (current) notFound();

  return <div className="page growth-page">
    <PageHeader title="Инструменты кабинета" back="/cabinet/settings" backLabel="Настройки" />
    {access.start && <Section title="Быстрый старт">
      <ActionLink href={root + "/import"} icon="clients">Импорт клиентов</ActionLink>
    </Section>}
  </div>;
}
