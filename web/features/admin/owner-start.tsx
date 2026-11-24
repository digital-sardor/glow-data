import { ActionLink, Section } from "../../components/ui";
import { Steps } from "../../components/ui/insight";
import type { Billing, Inbox, Sales } from "./model";

export function OwnerStart({ billing, sales, inbox }: { billing: Billing; sales: Sales; inbox: Inbox }) {
  const steps = [
    { label: "Задать цены тарифов", complete: billing.tariffs.every(row => row.price_sum != null), href: "/admin/billing?view=money#tariffs" },
    { label: "Создать приглашение", complete: sales.invitations.length > 0, href: "/admin/sales?invite=new" },
    { label: "Добавить первого лида", complete: sales.leads.length > 0, href: "/admin/sales?lead=new" },
    { label: "Опубликовать новость", complete: inbox.news.some(news => news.published), href: "/admin/inbox?view=news&edit=new" },
  ];
  const next = steps.find(step => !step.complete);
  if (!next) return null;
  return <Section title="Первые шаги" icon="check" description="Подготовьте панель к работе с первыми косметологами."
    action={<ActionLink href={next.href} size="sm">{next.label}</ActionLink>}>
    <Steps label="Настройка панели" items={steps.map(step => ({
      label: step.label, date: step.complete ? "Готово" : null,
    }))} />
  </Section>;
}
