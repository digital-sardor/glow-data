import { Health, SubStatus } from "../../components/ui/insight";
import { day, expiry, tiers, type Cabinet } from "./model";
export function Subscription({ c }: { c: Cabinet }) {
  const until = expiry(c);
  return c.status === "none" && !c.blocked ? (
    <span>{tiers[c.tier]} · без подписки</span>
  ) : (
    <SubStatus
      state={c.blocked ? "blocked" : c.status === "none" ? "cancelled" : c.status}
      until={tiers[c.tier] + (until ? " · до " + day(until, true) : "")}
    />
  );
}
export function Activity({ c }: { c: Cabinet }) {
  return c.health === "new" ? (
    <span className="small muted">Нет активности</span>
  ) : (
    <Health value={c.health === "active" ? "good" : c.health === "silent" ? "risk" : "watch"} />
  );
}
