import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionLink, Empty, Field, PageHeader, Section, Stack } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { dateText } from "../../lib/dates";
import { confirmBooking, submitReview } from "./public-actions";
import "./public.css";
import { icsDownload, publicBooking, publicReview, withPublicLink } from "./public-data";

type Props = { params: Promise<{ token: string }> };

export const publicLinkMetadata: Metadata = {
  title: { absolute: "Glow Data" },
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export async function PublicBookingPage({ params }: Props) {
  const { token } = await params;
  const booking = await withPublicLink(token, "booking", publicBooking);
  if (!booking) notFound();
  return <main className="page retention-public-page">
    <PageHeader title="Ваша запись" subtitle="Glow Data" />
    <Section title={`${dateText(booking.date)} · ${booking.time}`} icon="today">
      <Stack>
        {booking.address && <p>{booking.address}</p>}
        {booking.note && <p>{booking.note}</p>}
        {booking.confirmed ?
          <p role="status">Запись подтверждена</p> :
          <MutationForm save={confirmBooking} submit="Подтверждаю" variant="primary" block done="Запись подтверждена">
            <input type="hidden" name="token" value={token} />
          </MutationForm>}
        <div className="links-row">
          <a href={icsDownload(token, booking.start, booking.end)} download="booking.ics" className="btn">Добавить в календарь</a>
          {booking.address && <ActionLink href={`https://2gis.uz/tashkent/search/${encodeURIComponent(booking.address)}`}
            target="_blank" rel="noreferrer" variant="ghost">Открыть в 2GIS</ActionLink>}
        </div>
      </Stack>
    </Section>
  </main>;
}

export async function PublicReviewPage({ params }: Props) {
  const { token } = await params;
  const review = await withPublicLink(token, "review", publicReview);
  if (!review) notFound();
  return <main className="page retention-public-page">
    <PageHeader title="Отзыв о визите" subtitle="Glow Data" />
    {review.submitted ? <Empty icon="check" title="Спасибо за отзыв" /> :
      <Section title="Как прошёл визит?" icon="send">
        <MutationForm save={submitReview} submit="Оставить отзыв" variant="primary" block done="Отзыв сохранён">
          <input type="hidden" name="token" value={token} />
          <Field label="Оценка">
            <select name="rating" required defaultValue="">
              <option value="" disabled>Выберите от 1 до 5</option>
              {[5, 4, 3, 2, 1].map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </Field>
          <Field label="Комментарий" hint="По желанию">
            <textarea name="body" rows={3} maxLength={1000} />
          </Field>
        </MutationForm>
      </Section>}
  </main>;
}
