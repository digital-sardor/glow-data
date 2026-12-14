import { ActionLink, Button, Disclosure, Empty, Input, PageHeader, Section } from "../../components/ui";
import { EventFeed, KpiStrip, Meter } from "../../components/ui/insight";
import { features, type FeatureKey } from "../../lib/features";
import { RuleTarget } from "./rule-target";
import { AdminForm } from "./form";
import { readAdmin } from "./data";
import { DateField, Frame, Hidden, ListRow, Pick, TextBox, Views }
from "./parts";
import { OtpSettings } from "./otp-settings";
import { Reliability } from "./reliability";
import { storageHealth } from "../../lib/admin-health";

import { day, tiers, type System, type Cabinet, type OwnerSecurity, cabinetLabels, today } from "./model";
export async function SystemScreen({ params }: { params: Record<string, string | undefined> }) {
  const [sys, cabs, security] = await Promise.all([
    readAdmin<System>("system"), readAdmin<Cabinet[]>("cabinets"), readAdmin<OwnerSecurity>("security"),
  ]);
  const storage = await storageHealth();
  const observation = sys.observation;
  const commit = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12);
  const deployed = commit || observation.deployed_version;
  const deployedAt = commit && !observation.deployed_version?.startsWith(commit) ? null : observation.deployed_at;
  const checked = { ready: "Хранилище отвечает", unavailable: "Хранилище не ответило на проверку", unconfigured: "Хранилище не настроено на этом стенде" }[storage];
  const dateTime = (value: string | null) => value ? new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Tashkent", dateStyle: "short", timeStyle: "short",
  }).format(new Date(value)).replace(" ", "T") : "";
  const labels = cabinetLabels(cabs);
  const cabinet = cabs.find((c) => c.cabinet_id === params.cabinet),
    names = Object.fromEntries(cabs.map((c) => [c.cabinet_id, labels.label(c)]));
  const selected = Object.hasOwn(features, params.feature || "") ? (params.feature as FeatureKey) : null;
  const flag = sys.flags.find((f) => f.feature === selected && f.cabinet_id === (cabinet?.cabinet_id || null));
  const registry = Object.fromEntries(
    Object.entries(features)
      .sort((a, b) => a[1].title.localeCompare(b[1].title, "ru"))
      .map(([key, f]) => [key, f.title]),
  );
  const measuredMb = (bytes: number) => (bytes / 1000000).toLocaleString("ru-RU", { maximumFractionDigits: 1 }) + " МБ";
  const registration = sys.settings.invite_only ? "По приглашению" : "Открыта всем";
  // Если открыта настройка функции — вкладка «Режимы и функции», иначе по адресу.
  const view = params.view === "modes" || params.feature || params.cabinet ? "modes" : params.view === "settings" ? "settings" : "state";
  const numbers = <KpiStrip label="Состояние системы" items={[
    { label: "Объём базы", value: measuredMb(sys.database_bytes) },
    { label: "Хранилище фото", value: measuredMb(sys.storage_bytes) },
    { label: "Кабинеты", value: sys.cabinets },
    { label: "Сессии кабинетов", value: sys.sessions },
  ]} />;
  const limits = <Section title="Лимиты бесплатных планов" icon="bars"
    description="Цифры базы и фото относятся к текущей среде. Показатели Vercel можно записать по данным кабинета хостинга.">
    <Meter label="База · Supabase Free" used={sys.database_bytes / 1000000} limit={500} unit="МБ" />
    <Meter label="Фото · Supabase Free" used={sys.storage_bytes / 1000000} limit={1000} unit="МБ"
      note="Сумма размеров загруженных фото по учёту приложения." />
    {observation.vercel_requests == null ? <p>Вызовы Vercel Hobby · замера нет, лимит 1 000 000</p> :
      <Meter label="Вызовы · Vercel Hobby" used={observation.vercel_requests} limit={1000000} unit="вызовов" />}
    {observation.vercel_transfer_mb == null ? <p>Трафик Vercel Hobby · замера нет, лимит 100 ГБ</p> :
      <Meter label="Трафик · Vercel Hobby" used={observation.vercel_transfer_mb / 1000} limit={100} unit="ГБ" />}
    {observation.measured_on && <p className="small muted">Замер Vercel · {day(observation.measured_on)}</p>}
    <div className="row">
      <ActionLink size="sm" variant="ghost" href="https://supabase.com/pricing" target="_blank" rel="noreferrer">Лимиты Supabase</ActionLink>
      <ActionLink size="sm" variant="ghost" href="https://vercel.com/docs/limits" target="_blank" rel="noreferrer">Лимиты Vercel</ActionLink>
    </div>
  </Section>;
  const checks = <EventFeed label="Состояние платформы" items={[
    { icon: "check", text: "База отвечает", when: "При открытии страницы" },
    { icon: storage === "ready" ? "check" : "warn", text: checked, when: "При открытии страницы" },
    { icon: "clock", text: <>Последняя публикация · {deployed || <>
      <span className="adm-desktop">версия неизвестна</span><span className="adm-mobile adm-inline">Не отмечено</span>
    </>}</>, when: dateTime(deployedAt).replace("T", " · ") || "Время не записано" },
    { icon: "lock", text: "Резервная копия", when: dateTime(observation.backup_at).replace("T", " · ") || "Дата не записана" },
  ]} />;
  return (
    <Frame section="system">
      <PageHeader title="Система" subtitle={<>
        <span className="adm-desktop">База отвечает · {checked.toLowerCase()}</span>
        <span className="adm-mobile" title={checked}>{storage === "ready" ? "Сервисы доступны" : "Есть проблема"}</span>
      </>}>
        {/* Один экран — одна задача: состояние, режимы и функции, настройки и вход — на отдельных вкладках. */}
        <Views label="Разделы системы" current={view} links={[
          { key: "state", name: "Состояние", href: "/admin/system" },
          { key: "modes", name: "Режимы", href: "/admin/system?view=modes" },
          { key: "settings", name: "Настройки", href: "/admin/system?view=settings" },
        ]} />
      </PageHeader>
      {view === "state" && <>
      <div className="adm-desktop adm-system-numbers">{numbers}</div>
      <Reliability system={sys}/>
      <div className="adm-cols adm-cols-even adm-system-state">
        <div className="stack adm-desktop">{limits}</div>
        <div className="adm-mobile">
          <Disclosure quiet summary="Лимиты и технические данные">
            {numbers}
            {limits}
            {checks}
          </Disclosure>
        </div>
        <div className="stack">
        <Section title="Проверка" icon="check">
          <div className="adm-desktop adm-system-numbers">{checks}</div>
          <Disclosure quiet summary="Указать публикацию, резервную копию и замеры">
            <AdminForm op="ops_observation" label="Сохранить данные проверки">
              <Input name="deployed_version" label="Версия публикации" maxLength={100} defaultValue={observation.deployed_version ?? ""} />
              <Input name="deployed_at" label="Дата публикации, Ташкент" type="datetime-local" defaultValue={dateTime(observation.deployed_at)} />
              <Input name="backup_at" label="Дата резервной копии, Ташкент" type="datetime-local" defaultValue={dateTime(observation.backup_at)} />
              <Input name="vercel_requests" label="Вызовы Vercel с начала периода" type="number" min={0} max={2147483647} defaultValue={observation.vercel_requests ?? ""} />
              <Input name="vercel_transfer_mb" label="Трафик Vercel с начала периода, МБ" type="number" min={0} max={Number.MAX_SAFE_INTEGER} defaultValue={observation.vercel_transfer_mb ?? ""} />
              <DateField name="measured_on" label="Дата замера Vercel" value={observation.measured_on} max={today()} />
            </AdminForm>
          </Disclosure>
        </Section>
          <Section title="Последние ошибки сервера" icon="warn" count={sys.errors.length}>
            {sys.errors.length ? (
              <EventFeed
                label="Последние ошибки"
                items={errorGroups(sys.errors).map((g) => ({
                  when: (g.count > 1 ? g.count + " раза · последняя " : "") + day(g.last),
                  icon: "warn",
                  tone: "bad",
                  text:
                    (g.area === "admin" ? "Панель" : "Кабинет") +
                    " · " +
                    ({ render: "Отображение", database: "База данных", storage: "Хранилище" }[g.code] || g.code),
                }))}
              />
            ) : (
              <Empty title="Зарегистрированных ошибок нет" />
            )}
          </Section>
        </div>
      </div>
      </>}
      {view === "modes" && <div className="adm-cols adm-cols-even">
        <div className="stack">
        <Section title="Функции" icon="settings">
          {params.cabinet && !cabinet ? <div className="stack-sm" role="alert">
            <b>Кабинет недоступен</b>
            <p className="small muted">Выберите кабинет заново. Правила доступа не изменились.</p>
            <div><ActionLink href="/admin/system?view=modes" size="sm">К выбору кабинета</ActionLink></div>
          </div> : <RuleTarget key={`${cabinet?.cabinet_id ?? "all"}/${selected ?? ""}`}
            cabinetId={cabinet?.cabinet_id ?? ""} feature={selected ?? ""} controls={<>
            <Pick
              label="Область действия"
              name="cabinet"
              values={{ "": "Все кабинеты", ...names }}
              value={cabinet?.cabinet_id}
            />
            <Pick
              name="feature"
              label="Функция"
              values={{ "": "Выберите функцию", ...registry }}
              value={selected}
              required
            />
            <div>
              <Button>Открыть правило</Button>
            </div>
          </>}>
          {selected && (
            <div className="stack-sm">
              <h3>{registry[selected]}</h3>
              <p className="small muted">
                <span style={{ overflowWrap: "anywhere" }}>{cabinet ? labels.withEmail(cabinet) : "Все кабинеты"}</span> · в реестре{" "}
                {features[selected].ready ? "включена" : "выключена"} · {tiers[features[selected].tier]}
              </p>
              <AdminForm
                key={selected + (cabinet?.cabinet_id || "")}
                op="flag"
                label="Сохранить правило"
                confirmation={
                  "Изменить доступ к функции «" +
                  registry[selected] +
                  "» для " +
                  (cabinet ? labels.withEmail(cabinet) : "всех кабинетов") +
                  "?"
                }
              >
                <Hidden name="feature" value={selected} />
                <Hidden name="cabinet_id" value={cabinet?.cabinet_id || ""} />
                <Pick
                  label="Доступность"
                  name="enabled"
                  value={flag?.enabled == null ? "" : String(flag.enabled)}
                  values={{ "": "Наследовать", true: "Включить", false: "Выключить" }}
                />
                <Pick label="Уровень" name="tier" value={flag?.tier} values={{ "": "Наследовать", ...tiers }} />
              </AdminForm>
            </div>
          )}
          </RuleTarget>}
          <Disclosure summary={"Заданные правила · " + sys.flags.length}>
            {sys.flags.length ? (
              <ul className="list">
                {sys.flags.map((f) => (
                  <ListRow
                    key={f.id}
                    title={registry[f.feature] || f.feature}
                    href={"/admin/system?feature=" + f.feature + (f.cabinet_id ? "&cabinet=" + f.cabinet_id : "")}
                    sub={[
                      f.cabinet_id ? names[f.cabinet_id] : "Все кабинеты",
                      f.enabled === null ? null : f.enabled ? "Включена" : "Выключена",
                      f.tier && tiers[f.tier],
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  />
                ))}
              </ul>
            ) : (
              <p>Действуют правила реестра.</p>
            )}
          </Disclosure>
        </Section>
        </div>
        <div className="stack">
          <Section title="Режимы" icon="lock">
            <p>Регистрация · {registration}</p>
            <ActionLink href="/admin/sales" size="sm" variant="ghost">
              К настройке регистрации
            </ActionLink>
            <AdminForm
              op="settings"
              label="Сохранить режимы"
              confirmation="Применить выбранные правила версий ко всем кабинетам?"
            >
              <Pick
                name="show_internal"
                label="Служебные кабинеты в отчётах"
                value={String(sys.settings.show_internal)}
                values={{ false: "Скрывать", true: "Показывать" }}
              />
              <Pick
                name="self_tier"
                label="Версию меняет сам косметолог"
                value={String(sys.settings.self_tier)}
                values={{ true: "Разрешено", false: "Только владелец сервиса" }}
              />
              <Pick
                name="downgrade_expired"
                label="После окончания подписки"
                value={String(sys.settings.downgrade_expired)}
                values={{ false: "Только напоминать", true: "Переводить на базовую" }}
              />
            </AdminForm>
          </Section>
        </div>
      </div>}
      {view === "settings" && <div className="adm-cols adm-cols-even">
        <div className="stack">
        <Section title="Настройки сервиса" id="service" icon="settings">
          <AdminForm op="settings" label="Сохранить реквизиты и контакты">
            <Input name="service_name" label="Название сервиса" defaultValue={sys.settings.service_name} required maxLength={120} />
            <Input name="owner_contact" label="Контакт владельца для косметологов" defaultValue={sys.settings.owner_contact}
              hint="Например, имя в Telegram или почта. Контакт виден на экране обратной связи." maxLength={250} />
            <TextBox name="invoice_details" label="Реквизиты исполнителя для счёта" value={sys.settings.invoice_details} maxLength={3000} />
          </AdminForm>
          <div className="row">
            <ActionLink href="/admin/billing?view=money#tariffs" size="sm">Тарифы и длина пробного срока</ActionLink>
            <ActionLink href="/admin/sales" size="sm">Режим регистрации</ActionLink>
          </div>
        </Section>
        </div>
        <div className="stack">
        <Section title="Вход в панель" id="security" icon="lock">
          <OtpSettings enabled={security.otp_enabled} />
          <Disclosure quiet summary="Имя в панели">
            <AdminForm op="owner_profile" label="Сохранить имя">
              <Input name="display_name" label="Имя владельца" defaultValue={sys.owner_name} maxLength={80} required />
            </AdminForm>
          </Disclosure>
          <Disclosure summary={"Активные сессии · " + security.sessions.length}>
            {security.sessions.map(session => <div key={session.id} className="stack-sm">
              <p>{session.current ? "Текущая сессия" : "Другая сессия"} · {dateTime(session.started_at).replace("T", " · ")}
                <br /><span className="small muted">Истекает {dateTime(session.expires_at).replace("T", " · ")}</span></p>
              {!session.current && <AdminForm op="sessions_end" label="Завершить сессию" confirmation="Завершить этот вход в панель?">
                <Hidden name="id" value={session.id} />
              </AdminForm>}
            </div>)}
            <AdminForm op="sessions_end" label="Выйти везде" danger confirmation="Завершить все входы в панель, включая текущий?" />
          </Disclosure>
          <a className="btn btn-secondary" href="/admin/log/export" download>Выгрузить журнал</a>
        </Section>
        </div>
      </div>}
    </Frame>
  );
}

/** Одинаковые ошибки — одной строкой со счётчиком и датой последней. */
function errorGroups<E extends { area: string; code: string; occurred_at: string }>(errors: E[]) {
  const groups = new Map<string, { area: string; code: string; count: number; last: string }>();
  for (const e of errors) {
    const key = e.area + ":" + e.code, g = groups.get(key);
    if (g) { g.count += 1; if (e.occurred_at > g.last) g.last = e.occurred_at; }
    else groups.set(key, { area: e.area, code: e.code, count: 1, last: e.occurred_at });
  }
  return [...groups.values()];
}
