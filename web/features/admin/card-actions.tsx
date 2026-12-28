import type { ReactNode } from "react";
import { ActionLink, Banner } from "../../components/ui";
import { day, expiry, money, states, today, type Cabinet } from "./model";
import { JumpToTouch } from "./jump-to-touch";

export function subscriptionSummary(cabinet: Cabinet) {
  if(cabinet.status==="trial" && cabinet.trial_until && cabinet.trial_until<today())
    return {text:"Пробный период завершён "+day(cabinet.trial_until,true),tone:"accent"} as const;
  if (cabinet.status === "overdue") {
    const until = expiry(cabinet);
    const days = until ? (Date.parse(today()) - Date.parse(until)) / 86_400_000 : 0;
    const delay = days > 0 ? "просрочено " + days + " дн." : "просрочено";
    return {
      text: cabinet.price_sum == null ? "Подписка просрочена" : "Долг " + money(cabinet.price_sum) + " · " + delay,
      tone: "bad",
    } as const;
  }
  if (cabinet.status === "trial" && cabinet.trial_until)
    return { text: "Пробный до " + day(cabinet.trial_until, true), tone: "accent" } as const;
  if (cabinet.status === "active" && cabinet.paid_until)
    return { text: "Оплачено до " + day(cabinet.paid_until, true), tone: "good" } as const;
  return {
    text: cabinet.status === "none" ? "Подписка не оформлена" : states[cabinet.status],
    tone: "accent",
  } as const;
}

export function CardActions({ summary, cabinetId, invite }: {
  summary: { text: ReactNode; tone: "accent" | "bad" | "good" };
  cabinetId?: string;
  invite?: string;
}) {
  return <div className="adm-mobile adm-card-actions">
    <Banner tone={summary.tone}>{summary.text}</Banner>
    <div className="adm-card-actions-row">
      {cabinetId ? <ActionLink variant="primary" href={"/admin/billing?cabinet=" + cabinetId + "#payment"}>Внести оплату</ActionLink> :
        invite && <ActionLink variant="primary" href={invite}>Выдать пробный</ActionLink>}
      <ActionLink href="#outreach">Написать</ActionLink>
      <JumpToTouch />
    </div>
  </div>;
}
