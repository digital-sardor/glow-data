import { ActionLink, Disclosure, Empty, Input, PageHeader, Section } from "../../components/ui";
import { EventFeed, KpiStrip, Steps } from "../../components/ui/insight";
import { features, type FeatureKey } from "../../lib/features";
import { Activity, Subscription } from "./status";
import { DateField, Frame, Hidden, ListRow, Pick, TextBox } from "./parts";
import { AdminForm } from "./form";
import { GrowthChart } from "./overview";
import { tiers, states, cabinetName, bytes, day, inboxStates, methods, money, type CabinetDetail } from "./model";

function contactLinks(contact: string, name: string) {
  const number = contact.replace(/[()\s-]/g, ""),
    phone = /^\+?\d{8,15}$/.test(number) ? number.replace(/^\+/, "") : null;
  const username = /^(?:@|https:\/\/t\.me\/)([a-zA-Z][\w]{3,31})\/?$/.exec(contact)?.[1];
  const msg = encodeURIComponent("Здравствуйте" + (name ? ", " + name : "") + "! Пишу по вашему кабинету Glow Data.");
  return {
    telegram: username || phone ? "https://t.me/" + (username || "+" + phone) + "?text=" + msg : null,
    whatsapp: phone ? "https://wa.me/" + phone + "?text=" + msg : null,
  };
}
export function CabinetScreen({ c, editSubscription }: { c: CabinetDetail; editSubscription?: boolean }) {
  const id = c.cabinet_id,
    recipient = contactLinks(c.contact?.trim() || "", c.owner_name || "");
  return (
    <Frame section="cabinets">
      <PageHeader
        title={cabinetName(c)}
        back="/admin/cabinets"
        backLabel="К кабинетам"
        subtitle={[c.owner_name, c.email].filter(Boolean).join(" · ")}
        actions={
          <ActionLink href={"/admin/billing?cabinet=" + id + "#payment"} variant="primary" icon="plus">
            Внести оплату
          </ActionLink>
        }
      >
        <div className="row row-center">
          <Subscription c={c} />
          <Activity c={c} />
        </div>
      </PageHeader>
      <div className="adm-cols">
        <div className="admin-stack">
          <KpiStrip
            label="Использование"
            items={[
              { label: "Клиентки", value: c.clients },
              { label: "Приёмы за 30 дней", value: c.visits_30d },
              { label: "Фото", value: c.photos, note: bytes(c.storage_bytes) },
              { label: "Активность", value: day(c.last_active, true) },
            ]}
          />
          <Section title="Приёмы по неделям" icon="line">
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
          <Section title="Функции за 30 дней" icon="bars">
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
          <Section title="Сообщения от кабинета" icon="send" count={c.messages.length}>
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
            <Disclosure summary="Изменить подписку" open={editSubscription}>
              <AdminForm
                op="subscription"
                label="Сохранить подписку"
                confirmation="Применить версию, цену и сроки к этому кабинету?"
              >
                <Hidden name="cabinet_id" value={id} />
                <Pick label="Версия" name="tier" values={tiers} value={c.assigned_tier} />
                <Pick
                  label="Статус подписки"
                  name="status"
                  values={states}
                  value={c.status === "none" ? "trial" : c.status}
                />
                <DateField label="Пробный до" name="trial_until" value={c.trial_until} />
                <DateField label="Оплачено до" name="paid_until" value={c.paid_until} />
                <Input
                  name="agreed_price_sum"
                  label="Индивидуальная цена за период"
                  hint="Оставьте пустым, чтобы применять цену тарифа."
                  inputMode="numeric"
                  pattern="[0-9]+"
                  defaultValue={c.agreed_price_sum ?? ""}
                />
              </AdminForm>
            </Disclosure>
          </Section>
          <Section title="Оплаты" icon="cash" count={c.payments.length}>
            {c.payments.length ? (
              <ul className="list">
                {c.payments.map((p) => (
                  <ListRow
                    key={p.id}
                    title={money(p.amount_sum)}
                    sub={day(p.paid_on) + " · " + methods[p.method] + (p.reversal_of ? " · Исправление" : "")}
                  />
                ))}
              </ul>
            ) : (
              <Empty title="Оплат пока нет" />
            )}
          </Section>
          <Section id="contact" title="Заметка и следующий шаг" icon="edit">
            <p className="admin-text">{c.note || "Заметки пока нет."}</p>
            <p className="small muted">
              {[c.source, c.contact, c.next_action, c.due_on && day(c.due_on)].filter(Boolean).join(" · ")}
            </p>
            <div className="row">
              {recipient.telegram && (
                <ActionLink href={recipient.telegram} target="_blank" rel="noreferrer">
                  Telegram
                </ActionLink>
              )}
              {recipient.whatsapp && (
                <ActionLink href={recipient.whatsapp} target="_blank" rel="noreferrer">
                  WhatsApp
                </ActionLink>
              )}
            </div>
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
