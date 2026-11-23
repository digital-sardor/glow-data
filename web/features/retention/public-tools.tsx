import { Section, Stack } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { inCabinet } from "../../lib/session";
import { dateText } from "../../lib/dates";
import type { SlotProps } from "../tier/slots";
import { revokeLink } from "./public-actions";
import type { PublicKind } from "./public-data";
import { IssuePublicLink } from "./public-tools-ui";

async function LinkTools({ kind, props }: { kind: PublicKind; props: SlotProps["appointment"] }) {
  if ((kind === "booking" && (props.visitId || props.status !== "booked")) || (kind === "review" && !props.visitId)) return null;
  const data = await inCabinet(async sql => {
    const [appointment] = await sql<{ future: boolean; rating: number | null; body: string | null }[]>`
      select (a.scheduled_on + a.scheduled_at) at time zone 'Asia/Tashkent' > now() as future,
        r.rating, r.body
      from glow.appointments a left join glow.visits v on v.appointment_id = a.id left join glow.retention_reviews r on v.id = r.visit_id where a.id = ${props.appointmentId}`;
    if (!appointment || (kind === "booking" && !appointment.future)) return null;
    const [invite] = await sql<{ until: string; time: string }[]>`
      select (expires_at at time zone 'Asia/Tashkent')::date::text as until,
        to_char(expires_at at time zone 'Asia/Tashkent', 'HH24:MI') as time
      from glow.retention_public_links where appointment_id = ${props.appointmentId} and kind = ${kind}
        and revoked_at is null and expires_at > now()`;
    return { ...appointment, invite };
  });
  if (!data) return null;
  return <Section title={kind === "booking" ? "Карточка записи по ссылке" : "Отзыв по ссылке"} icon="link">
    <Stack>
      {kind === "review" && data.rating !== null ? <Stack small><p>Оценка {data.rating} из 5</p>{data.body && <p>{data.body}</p>}</Stack> :
        <IssuePublicLink kind={kind} appointmentId={props.appointmentId} active={!!data.invite} />}
      {data.invite && data.rating === null && <>
        <p>Ссылка действует до {dateText(data.invite.until)}, {data.invite.time}. Новая ссылка заменит текущую.</p>
        <MutationForm save={revokeLink} submit="Отозвать ссылку" done="Ссылка отозвана">
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="appointmentId" value={props.appointmentId} />
        </MutationForm>
      </>}
    </Stack>
  </Section>;
}

export function BookingLinkTools(props: SlotProps["appointment"]) { return <LinkTools kind="booking" props={props} />; }
export function ReviewLinkTools(props: SlotProps["appointment"]) { return <LinkTools kind="review" props={props} />; }
