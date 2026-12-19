import { readDashboard } from "../../../../features/admin/data";


function cell(value: string | number | null) {
  const text = value == null ? "" : String(value);
  const literal = /^\s*[=+\-@]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + literal.replaceAll('"', '""') + '"';
}

export async function GET() {
  const {journal:rows} = await readDashboard("journal");
  const csv = [
    ["Время", "Автор", "Действие", "Запись", "Кабинет", "Было", "Стало"],
    ...rows.map(row => [row.occurred_at, row.actor, row.action, row.target, row.cabinet_id,
      JSON.stringify(row.details.before ?? {}), JSON.stringify(row.details.after ?? {})]),
  ].map(row => row.map(cell).join(";")).join("\r\n");
  return new Response("\uFEFF" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="glow-journal.csv"',
      "Cache-Control": "private, no-store",
    },
  });
}
