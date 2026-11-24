import { ActionLink, Button, Disclosure, Empty, PageHeader, Section } from "../../components/ui";
import { EventFeed, KpiStrip } from "../../components/ui/insight";
import { features, type FeatureKey } from "../../lib/features";
import { AdminForm } from "./form";
import { readAdmin } from "./data";
import { Frame, Hidden, ListRow, Pick } from "./parts";
import { bytes, day, tiers, type System, type Cabinet, cabinetName } from "./model";
export async function SystemScreen({ params }: { params: Record<string, string | undefined> }) {
  const [sys, cabs] = await Promise.all([readAdmin<System>("system"), readAdmin<Cabinet[]>("cabinets")]);
  const cabinet = cabs.find((c) => c.cabinet_id === params.cabinet),
    names = Object.fromEntries(cabs.map((c) => [c.cabinet_id, cabinetName(c)]));
  const selected = Object.hasOwn(features, params.feature || "") ? (params.feature as FeatureKey) : null;
  const flag = sys.flags.find((f) => f.feature === selected && f.cabinet_id === (cabinet?.cabinet_id || null));
  const registry = Object.fromEntries(
    Object.entries(features)
      .sort((a, b) => a[1].title.localeCompare(b[1].title, "ru"))
      .map(([key, f]) => [key, f.title]),
  );
  const registration = sys.settings.invite_only ? "По приглашению" : "Открыта всем";
  return (
    <Frame section="system">
      <PageHeader title="Система" subtitle="Состояние платформы и доступ к функциям" />
      <KpiStrip
        label="Состояние системы"
        items={[
          { label: "Объём базы", value: bytes(sys.database_bytes) },
          { label: "Хранилище фото", value: bytes(sys.storage_bytes) },
          { label: "Кабинеты", value: sys.cabinets },
          { label: "Сессии кабинетов", value: sys.sessions },
        ]}
      />
      <div className="adm-cols">
        <Section title="Функции" icon="settings">
          <form className="stack-sm admin-form" method="get" action="/admin/system">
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
          </form>
          {selected && (
            <div className="stack-sm">
              <h3>{registry[selected]}</h3>
              <p className="small muted">
                {cabinet ? cabinetName(cabinet) : "Все кабинеты"} · в реестре{" "}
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
                  (cabinet ? cabinetName(cabinet) : "всех кабинетов") +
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
        <div className="admin-stack">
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
          <Section title="Последние ошибки сервера" icon="warn" count={sys.errors.length}>
            {sys.errors.length ? (
              <EventFeed
                label="Последние ошибки"
                items={sys.errors.map((e) => ({
                  when: day(e.occurred_at),
                  icon: "warn",
                  tone: "bad",
                  text:
                    (e.area === "admin" ? "Панель" : "Кабинет") +
                    " · " +
                    ({ render: "Отображение", database: "База данных", storage: "Хранилище" }[e.code] || e.code),
                }))}
              />
            ) : (
              <Empty title="Зарегистрированных ошибок нет" />
            )}
          </Section>
        </div>
      </div>
    </Frame>
  );
}
