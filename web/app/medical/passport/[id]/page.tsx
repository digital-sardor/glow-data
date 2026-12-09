import { notFound } from "next/navigation";
import { ActionLink, PageHeader, Section, Stack } from "../../../../components/ui";
import { can } from "../../../../lib/features";
import { cabinet, dateText, requireId, windowText } from "../../../../lib/practice";
import { formatQty } from "../../../../features/stock2/quantity";
import { passportVisits } from "../../../../features/medical/passport-data";
import { PrintButton } from "../../../../features/medical/print-button";
import "../../../../features/medical/medical.css";
import "../../../../features/medical/passport.css";

export const dynamic = "force-dynamic";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = requireId((await params).id);
  const { name, visits } = await cabinet(async (sql) => {
    if (!(await can("procedurePassport", sql))) notFound();
    const [c] = await sql<{ name: string }[]>`select name from glow.clients where id=${id}`;
    if (!c) notFound();
    return { name: c.name, visits: await passportVisits(sql, id) };
  });
  return (
    <main className="medical-passport" data-medical="passport">
      <div className="medical-print-tools">
        <ActionLink href={"/cabinet/clients/" + id} icon="chevron-left">
          К карточке
        </ActionLink>
        <PrintButton />
      </div>
      <PageHeader title="Паспорт процедур" subtitle={name} />
      {visits.map((v) => (
        <Section key={v.id} title={dateText(v.day)}>
          <Stack>
            {v.procedures.length ? (
              v.procedures.map((p, i) => (
                <div key={i} className="medical-procedure">
                  <h3>{p.name}</h3>
                  <p>
                    <strong>{p.source === "agreed" ? "Согласованный повтор" : "Ориентир для повтора"}</strong>
                    <br />
                    {p.since && p.until ? windowText(p.since, p.until) : "Срок не указан"}
                    {p.since && p.source === "current" && " · по текущему паспорту услуги"}
                  </p>
                  <p>
                    <strong>
                      {p.snapshot || !p.care ? "Уход после процедуры" : "Уход по текущему паспорту услуги"}
                    </strong>
                    <br />
                    {p.care || "Памятка не заполнена"}
                  </p>
                </div>
              ))
            ) : (
              <p>Название процедуры не указано.</p>
            )}
            <div>
              <h3>Использованные препараты</h3>
              {v.materials.length ? (
                <ul>
                  {v.materials.map((m, i) => (
                    <li key={i}>
                      {m.name} · <span className="nowrap">партия {m.series}</span> · {formatQty(m.milli, m.unit)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="small muted">Списаний препаратов нет.</p>
              )}
            </div>
          </Stack>
        </Section>
      ))}
      {!visits.length && <p>Завершённых приёмов пока нет.</p>}
    </main>
  );
}
