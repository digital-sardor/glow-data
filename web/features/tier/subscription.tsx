import styles from "./subscription.module.css";
import Link from "next/link";
import { Disclosure, Notice, Section } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { plural } from "../../components/clients/format";
import { dateText } from "../../lib/dates";
import { accessFor, features, type FeatureKey } from "../../lib/features";
import { cabinet } from "../../lib/practice";
import { currentCabinetPolicy, type CabinetPolicy, type Plan } from "../../lib/admin-cabinet";
import { requestSubscription } from "./actions";
import { pendingRequest } from "./requests";

const label = { basic: "Базовая", pro: "Pro" };
type Term = NonNullable<CabinetPolicy["subscription"]>;

function price(plan: Plan) {
  if (plan.price === null) return "Цена по запросу";
  const period = plan.months === 1 ? "месяц" : plan.months + " " + plural(plan.months, "месяц", "месяца", "месяцев");
  return BigInt(plan.price).toLocaleString("ru-RU") + " сум за " + period;
}

function status(term: Term) {
  if (term.status === "cancelled") return "Подписка отменена";
  if (term.status === "overdue") return "Срок оплаты прошёл";
  const trial = term.status === "trial";
  const name = trial ? "Пробный период" : "Подписка";
  if (!term.until || term.days === null) return name + " · срок не указан";
  if (term.days < 0) return (trial ? "Пробный период завершился " : "Подписка закончилась ") + dateText(term.until);
  if (term.days === 0) return trial ? "Сегодня последний день пробного периода" : "Сегодня последний день подписки";
  return name + " до " + dateText(term.until) + " включительно";
}

export async function ExpiryReminder() {
  const { subscription: term } = await currentCabinetPolicy();
  if (!term || term.status === "cancelled" || term.status === "overdue" ||
    term.days === null || term.days > 3 || term.days < -3) return null;
  if (await cabinet(pendingRequest)) return null;
  return <Link href="/cabinet/pro" prefetch={false} className="first-steps-line">
    <span>{status(term)}</span><b>Тарифы</b>
  </Link>;
}

export async function Subscription({ policy }: { policy: CabinetPolicy }) {
  const { subscription: term, plans, tier, flags, owner_contact } = policy;
  const benefits = (Object.keys(features) as FeatureKey[]).filter(key => accessFor(key, "basic", flags) === "locked");
  const requestable = !!plans && accessFor("growthTools", tier, flags) === "open";
  const pending = requestable && await cabinet(pendingRequest);
  const target = term?.tier ?? tier;
  return <>
    {(term || plans || owner_contact) && <Section title={term ? status(term) : "Тарифы"}>
      <div className={styles.layout}>
        <div className="stack-sm">
        {plans && <ul className="list">{([target, target === "basic" ? "pro" : "basic"] as const).map(key =>
          <li className="lrow" key={key}><span className="lrow-main">
            <span className="lrow-title">{label[key]}{key === tier ? " · текущая версия" : ""}</span>
            <span className="lrow-sub">{term?.tier === key && key !== tier ? "По подписке · " : ""}{price(term?.tier === key ? term : plans[key])}</span>
          </span></li>)}</ul>}
        {term?.tier === "pro" && term.downgrade && term.days !== null && term.days >= 0 &&
          <p className="small muted">Без продления после окончания срока останется базовая версия.</p>}
        {owner_contact && <p className="small muted">Связаться с владельцем · {owner_contact}</p>}
        </div>
        {pending ? <Notice tone="good">Заявка у владельца. До подтверждения условия остаются прежними.</Notice> :
          requestable && <MutationForm save={requestSubscription} variant="primary" submit="Оставить заявку" done="Заявка сохранена">
            <label className="field">Тариф для заявки
              <select name="tier" defaultValue={target}><option value="basic">Базовая</option><option value="pro">Pro</option></select>
            </label>
            <p className="small muted">Владелец получит запрос на подключение или продление. Деньги не списываются.</p>
          </MutationForm>}
      </div>
    </Section>}
    {!!benefits.length && <Disclosure summary={`Что входит только в Pro · ${benefits.length}`}>
      <ul className={styles.benefits}>{benefits.map(key => <li key={key}>{features[key].title}</li>)}</ul>
    </Disclosure>}
  </>;
}
