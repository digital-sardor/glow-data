import { ActionLink, Disclosure, Empty, Input, PageHeader, Section } from "../../components/ui";
import { EventFeed, KpiStrip, Reasons, Steps } from "../../components/ui/insight";
import { features, type FeatureKey } from "../../lib/features";
import { Activity, Subscription } from "./status";
import { DateField, Frame, Hidden, ListRow, TextBox } from "./parts";
import { SubscriptionTerms } from "./subscription-terms";
import { AdminForm } from "./form";
import { CardActions, subscriptionSummary } from "./card-actions";
import { GrowthChart } from "./overview";
import { cabinetHealth } from "./health";
import { Outreach, Touches } from "./outreach";
import { tiers, cabinetName, bytes, day, inboxStates, methods, money, today, type CabinetDetail, type System } from "./model";

export function CabinetScreen({ c, settings, editSubscription, grantPro }: {
  c: CabinetDetail; settings: System["settings"]; editSubscription?: boolean; grantPro?: boolean;
}) {
  const id = c.cabinet_id;
  const health = cabinetHealth(c, today());
  const summary = subscriptionSummary(c);
  const canGrant = !c.blocked && (c.status==="none" || (c.status==="trial" && (c.trial_until??"")>=today()) ||
    (c.status==="active" && (c.paid_until??"")>=today()));
  return (
    <Frame section="cabinets">
      <PageHeader
        title={cabinetName(c)}
        back="/admin/cabinets"
        backLabel="К кабинетам"
        subtitle={[c.owner_name, c.email].filter(Boolean).join(" · ")}
        actions={
          <ActionLink className="adm-desktop" href={"/admin/billing?cabinet=" + id + "#payment"} variant="primary" icon="plus">
            Внести оплату
          </ActionLink>
        }
      >
        <div className="row row-center adm-desktop">
          <Subscription c={c} />
          <Activity c={c} />
        </div>
      </PageHeader>
      <CardActions cabinetId={id} summary={c.blocked ? { text: "Вход закрыт · " + summary.text, tone: "bad" } : summary} />
      <div className="adm-cols" data-phone-order="">
        <div className="admin-stack">
          <KpiStrip
            label="Использование"
            items={[
              { label: "Клиенты", value: c.clients },
              { label: "Приёмы за 30 дней", value: c.visits_30d },
              { label: "Фото", value: c.photos, note: bytes(c.storage_bytes) },
              { label: "Активность", value: day(c.last_active, true) },
            ]}
          />
          <Outreach name={c.owner_name || ""} contact={c.contact || ""} suggested={health.template}
            service={settings.service_name} ownerContact={settings.owner_contact} />
          <Touches rows={c.touches} id={id} target="cabinet_id" />
          <Section title="Приёмы по неделям" icon="line" className={c.weekly.some(w => w.visits > 0) ? undefined : "adm-desktop"}>
            <GrowthChart cabinet weeks={c.weekly} />
          </Section>
          <Section title="Активация" icon="check">
            <Steps
              label="Шаги активации"
              items={[
                { label: "Регистрация", date: c.registered_at ? day(c.registered_at) : "Дата неизвестна" },
                {
                  label: "Назвали кабинет",
                  date: c.named_at ? day(c.named_at) : c.cabinet_title ? "Дата неизвестна" : null,
                },
                { label: "Добавили клиентку", date: c.first_client && day(c.first_client) },
                { label: "Закрыли первый приём", date: c.first_visit && day(c.first_visit) },
                { label: "Вернулись на второй неделе", date: c.second_week && day(c.second_week) },
              ]}
            />
          </Section>
          <Section title="Функции за 30 дней" icon="bars" className={c.features.length ? undefined : "adm-desktop"}>
            {c.features.length ? (
              <ul className="list">
                {c.features.map((k) => (
                  <ListRow key={k} title={features[k as FeatureKey]?.title || k} />
                ))}
              </ul>
            ) : (
              <Empty title="Зафиксированных действий нет" />
            )}
          </Section>
          <Section title="Сообщения от кабинета" icon="send" count={c.messages.length} className={c.messages.length ? undefined : "adm-desktop"}>
            {c.messages.length ? (
              <>
                <EventFeed
                  label="Сообщения косметолога"
                  items={c.messages.map((m) => ({
                    when: day(m.submitted_at) + " · " + inboxStates[m.status],
                    icon: "send",
                    text: m.body,
                  }))}
                />
                <ActionLink href={"/admin/inbox?cabinet=" + id} variant="ghost">
                  Открыть входящие
                </ActionLink>
              </>
            ) : (
              <Empty title="Сообщений пока нет" />
            )}
          </Section>
        </div>
        <div className="admin-stack adm-first-narrow">
          <Section title="Здоровье кабинета" icon="check">
            <Reasons label="Причины оценки" items={health.reasons.length ? health.reasons :
              [{ text: "Регулярно работает, подписка в порядке", tone: "good" }]} />
          </Section>
          <Section id="subscription" title="Подписка" icon="card">
            <dl className="facts">
              <div>
                <dt>Версия</dt>
                <dd>{tiers[c.tier]}</dd>
              </div>
              <div>
                <dt>Цена за период</dt>
                <dd>{money(c.price_sum)}</dd>
              </div>
              <div>
                <dt>Оплачено до</dt>
                <dd>{day(c.paid_until)}</dd>
              </div>
              <div>
                <dt>Пробный до</dt>
                <dd>{day(c.trial_until)}</dd>
              </div>
            </dl>
            <ActionLink href={"/admin/billing/invoice/" + id} size="sm">Счёт на оплату</ActionLink>
            {grantPro && !canGrant && <p role="status">Для Pro выберите статус и новый срок подписки.</p>}
            {grantPro && canGrant && c.assigned_tier !== "pro" && (
              <AdminForm op="grant_pro" label="Выдать Pro" confirmation="Выдать этому кабинету Pro? Оплата при этом не записывается.">
                <Hidden name="cabinet_id" value={id} />
                <Hidden name="revision" value={c.revision ?? "none"} />
              </AdminForm>
            )}
            <Disclosure summary="Изменить подписку" open={editSubscription || !!grantPro}>
              <AdminForm
                op="subscription"
                label="Сохранить подписку"
                confirmation="Применить версию, цену и сроки к этому кабинету?"
              >
                <Hidden name="cabinet_id" value={id} />
                <Hidden name="revision" value={c.revision ?? "none"} />
                <SubscriptionTerms key={`${id}-${c.revision}-${grantPro ? "grant" : "edit"}`} grant={!!grantPro} date={today()} downgrade={settings.downgrade_expired}
                  current={{assigned_tier:c.assigned_tier, status:c.status, paid_until:c.paid_until,
                    trial_until:c.trial_until, agreed_price_sum:c.agreed_price_sum, blocked:c.blocked}} />
              </AdminForm>
            </Disclosure>
          </Section>
          <Section title="Оплаты" icon="cash" count={c.payments.length} className={c.payments.length ? undefined : "adm-desktop"}>
            {c.payments.length ? (
              <ul className="list">
                {c.payments.map((p) => (
                  <ListRow
                    key={p.id}
                    title={money(p.amount_sum)}
                    sub={day(p.paid_on) + " · " + methods[p.method] + (p.reversal_of ? " · Обратная запись" :
                      c.payments.some(row => row.reversal_of === p.id) ? " · Исправлена" : "")}
                    href={`/admin/billing?entry=${p.id}#ledger`}
                  />
                ))}
              </ul>
            ) : (
              <Empty title="Оплат пока нет" />
            )}
          </Section>
          <Section id="contact" title="Заметка и следующий шаг" icon="edit">
            <p className={"admin-text" + (c.note ? "" : " adm-desktop")}>{c.note || "Заметки пока нет."}</p>
            <p className="small muted">
              {[c.source, c.contact, c.next_action, c.due_on && day(c.due_on)].filter(Boolean).join(" · ")}
            </p>
            <Disclosure summary="Изменить заметку и контакт">
              <AdminForm op="cabinet_note" label="Сохранить заметку">
                <Hidden name="cabinet_id" value={id} />
                <TextBox name="note" label="Заметка" value={c.note} />
                <Input
                  name="contact"
                  label="Контакт косметолога"
                  hint="Телефон с кодом страны или @имя в Telegram."
                  defaultValue={c.contact || ""}
                />
                <Input name="source" label="Источник" defaultValue={c.source || ""} />
                <Input name="next_action" label="Следующий шаг" defaultValue={c.next_action || ""} />
                <DateField name="due_on" label="Дата следующего шага" value={c.due_on} />
              </AdminForm>
            </Disclosure>
          </Section>
          <Section title="Вход в кабинет" icon="lock">
            <p>{c.blocked ? "Вход заблокирован." : "Вход разрешён."}</p>
            <AdminForm
              op="block"
              label={c.blocked ? "Разблокировать вход" : "Заблокировать вход"}
              danger={!c.blocked}
              confirmation={
                c.blocked
                  ? "Разрешить косметологу войти снова?"
                  : "Завершить действующие сессии и заблокировать вход косметолога?"
              }
            >
              <Hidden name="cabinet_id" value={id} />
              <Hidden name="blocked" value={String(!c.blocked)} />
            </AdminForm>
          </Section>
        </div>
      </div>
    </Frame>
  );
}
