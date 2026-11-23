import { ActionLink, Empty, Stack } from "../../components/ui";
import { HashSheet } from "../../components/ui/hash-sheet";
import { ActionList, ActionItem } from "../../components/ui/cards";
import { MutationForm } from "../../components/ui/mutation-form";
import { cabinet } from "../../lib/practice";
import { can } from "../../lib/features";
import { notices } from "./notification-data";
import { markSeen } from "./notification-action";

export async function CabinetNotifications() {
  if (!(await can("notifications"))) return null;
  const items = await cabinet(notices);
  const unread = items.filter((n) => n.unread);
  const visible = [...unread, ...items.filter((n) => !n.unread)].slice(0, 25);
  return (
    <div className="dayplan dayplan-notifications">
      <ActionLink
        href="#day-notifications"
        icon="bell"
        size="sm"
        aria-haspopup="dialog"
        aria-label={`Уведомления, новых: ${unread.length}`}
      >
        <span className="dayplan-notifications-label">Уведомления</span>{unread.length > 0 && <span className="count">{unread.length}</span>}
      </ActionLink>
      <HashSheet hash="#day-notifications" title="Уведомления">
        <div className="dayplan">
          <Stack>
            {visible.length ? (
              <ActionList label="Уведомления кабинета">
                {visible.map((n) => (
                  <ActionItem
                    key={n.key}
                    icon={n.unread ? "bell" : "check"}
                    tone={n.unread ? "accent" : "neutral"}
                    title={n.title}
                    reason={n.detail}
                    meta={n.unread ? "Новое" : "Прочитано"}
                    action={
                      <a href={n.href} className="btn btn-sm">
                        {n.label}
                      </a>
                    }
                  />
                ))}
              </ActionList>
            ) : (
              <Empty title="Новых уведомлений нет" icon="bell" />
            )}
            {items.length > visible.length && (
              <p>
                Показано {visible.length} из {items.length}. Сначала идут непрочитанные.
              </p>
            )}
            {unread.length > 0 && (
              <MutationForm save={markSeen} submit="Отметить показанные прочитанными" done="Уведомления прочитаны">
                {visible
                  .filter((n) => n.unread)
                  .map((n) => (
                    <input type="hidden" key={n.key} name="notice" value={n.key} />
                  ))}
              </MutationForm>
            )}
          </Stack>
        </div>
      </HashSheet>
    </div>
  );
}
