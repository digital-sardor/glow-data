import { ActionLink, Disclosure, Empty, Input, PageHeader, Section, Tag } from "../../components/ui";
import { CopyText } from "./copy-text";
import { AdminForm } from "./form";
import { Frame, Hidden, Pick, TextBox, Views } from "./parts";
import { readAdmin } from "./data";
import { day, inboxStates, cabinetUrl, cabinetName, type Inbox, type Cabinet } from "./model";
const replies = [
  { label: "Скопировать подтверждение", text: "Спасибо, что написали. Я посмотрю и вернусь с ответом." },
  { label: "Скопировать ответ об исправлении", text: "Исправление готово. Проверьте, пожалуйста, в своём кабинете." },
];

export async function InboxScreen({ params }: { params: Record<string, string | undefined> }) {
  const [data, rows] = await Promise.all([readAdmin<Inbox>("messages"), readAdmin<Cabinet[]>("cabinets")]);
  const names = new Map(rows.map((c) => [c.cabinet_id, cabinetName(c)])),
    view = params.view || "inbox";
  const messages = data.inbox.filter((m) => (!params.cabinet || m.cabinet_id === params.cabinet) && (!params.tag || m.tag === params.tag));
  const news = data.news.find((n) => n.id === params.edit);
  const rank = { new: 0, working: 1, resolved: 2 } as Record<string, number>;
  const open = messages.filter(m => m.status !== "resolved").sort((x, y) => (rank[x.status] ?? 1) - (rank[y.status] ?? 1));
  const done = messages.filter(m => m.status === "resolved");
  return (
    <Frame section="inbox">
      <PageHeader
        title="Сообщения"
        subtitle={"Новых от косметологов · " + data.inbox.filter((m) => m.status === "new").length}
        actions={
          view === "news" && (
            <ActionLink href="/admin/inbox?view=news&edit=new" variant="primary" icon="plus">
              Написать новость
            </ActionLink>
          )
        }
      >
        <Views
          label="Разделы сообщений"
          current={view}
          links={[
            { key: "inbox", name: "Входящие", href: "/admin/inbox" },
            { key: "news", name: "Что нового", href: "/admin/inbox?view=news" },
            { key: "announcement", name: "Объявление", href: "/admin/inbox?view=announcement" },
          ]}
        />
      </PageHeader>
      {view === "announcement" ? (
        <Section
          title="Объявление в кабинетах"
          icon="send"
          description="Одна строка для всех кабинетов. Очистите текст, чтобы её снять."
        >
          <AdminForm
            op="settings"
            label="Сохранить объявление"
            confirmation="Изменить строку объявления во всех кабинетах? Пустой текст снимет объявление."
          >
            <TextBox name="announcement" label="Текст объявления" value={data.announcement} maxLength={500} />
          </AdminForm>
        </Section>
      ) : view === "news" ? (
        <>
          {(news || params.edit === "new") && (
            <Section title={news ? "Редактировать новость" : "Новая новость"} icon="edit">
              <AdminForm
                key={params.edit}
                op="news"
                label="Сохранить новость"
                confirmation="Сохранить текст и выбранный статус публикации?"
                create={!news}
              >
                {news && <Hidden name="id" value={news.id} />}
                <Input name="title" label="Заголовок" defaultValue={news?.title} required maxLength={160} />
                <TextBox name="body" label="Текст новости" value={news?.body} maxLength={5000} required />
                <Pick
                  name="published"
                  label="Публикация"
                  values={{ false: "Черновик", true: "Опубликовать для всех кабинетов" }}
                  value={String(news?.published || false)}
                />
              </AdminForm>
            </Section>
          )}
          <Section title="Что нового" icon="sparkle" description="Опубликованные новости появляются в ленте кабинетов.">
            {data.news.length ? (
              <ul className="list">
                {data.news.map((n) => (
                  <li className="lrow" key={n.id}>
                    <div className="lrow-main">
                      <b className="lrow-title">{n.title}</b>
                      <span className="lrow-sub">
                        {n.published ? "Опубликовано · " + day(n.published_at) : "Черновик"}
                      </span>
                      <p className="admin-text">{n.body}</p>
                      <ActionLink href={"/admin/inbox?view=news&edit=" + n.id} variant="ghost" size="sm">
                        Редактировать
                      </ActionLink>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title="Новостей пока нет" />
            )}
          </Section>
        </>
      ) : (
        <Section
          title="Входящие"
          icon="send"
          count={messages.length}
          action={
            (params.cabinet || params.tag) && (
              <ActionLink href="/admin/inbox" size="sm" variant="ghost">
                Все сообщения
              </ActionLink>
            )
          }
        >
          {messages.length ? (<>
            {/* Сначала новые, потом «в работе»; решённые — свёрнуты ниже (круг Q2-1 критиков). */}
            <ul className="list">{open.map((m) => (
                <li key={m.id} className="stack-sm">
                  <div className="lrow">
                    <div className="lrow-main">
                      <b className="lrow-title">{names.get(m.cabinet_id)}</b>
                      <span className="lrow-sub">{day(m.submitted_at)}</span>
                    </div>
                    <Tag tone={m.status === "new" ? "accent" : "neutral"}>{inboxStates[m.status]}</Tag>
                  </div>
                  <p className="admin-text">{m.body}</p>
                  <Disclosure quiet summary="Ответить и разобрать">
                    <ActionLink href={cabinetUrl(m.cabinet_id)} variant="ghost">
                      Карточка кабинета
                    </ActionLink>
                    <AdminForm op="inbox" label="Сохранить разбор">
                      <Hidden name="id" value={m.id} />
                      <Hidden name="cabinet_id" value={m.cabinet_id} />
                      <Pick name="status" label="Статус сообщения" value={m.status} values={inboxStates} />
                      <Disclosure quiet summary="Шаблоны ответа">
                        {replies.map(reply => <div className="stack-sm" key={reply.label}>
                          <p>{reply.text}</p>
                          <div><CopyText text={reply.text} label={reply.label} /></div>
                        </div>)}
                      </Disclosure>
                      <Input name="tag" label="Тема запроса" defaultValue={m.tag} maxLength={80}
                        hint="Сообщения с одинаковой меткой считаются вместе в разделе «Продукт»." />
                      <TextBox label="Внутренняя заметка" name="note" value={m.note} />
                    </AdminForm>
                  </Disclosure>
                </li>
              ))}</ul>
            {done.length > 0 && <Disclosure quiet summary={"Решённые · " + done.length}><ul className="list">{done.map((m) => (
                <li key={m.id} className="stack-sm">
                  <div className="lrow">
                    <div className="lrow-main">
                      <b className="lrow-title">{names.get(m.cabinet_id)}</b>
                      <span className="lrow-sub">{day(m.submitted_at)}</span>
                    </div>
                    <Tag tone={m.status === "new" ? "accent" : "neutral"}>{inboxStates[m.status]}</Tag>
                  </div>
                  <p className="admin-text">{m.body}</p>
                  <Disclosure quiet summary="Ответить и разобрать">
                    <ActionLink href={cabinetUrl(m.cabinet_id)} variant="ghost">
                      Карточка кабинета
                    </ActionLink>
                    <AdminForm op="inbox" label="Сохранить разбор">
                      <Hidden name="id" value={m.id} />
                      <Hidden name="cabinet_id" value={m.cabinet_id} />
                      <Pick name="status" label="Статус сообщения" value={m.status} values={inboxStates} />
                      <Disclosure quiet summary="Шаблоны ответа">
                        {replies.map(reply => <div className="stack-sm" key={reply.label}>
                          <p>{reply.text}</p>
                          <div><CopyText text={reply.text} label={reply.label} /></div>
                        </div>)}
                      </Disclosure>
                      <Input name="tag" label="Тема запроса" defaultValue={m.tag} maxLength={80}
                        hint="Сообщения с одинаковой меткой считаются вместе в разделе «Продукт»." />
                      <TextBox label="Внутренняя заметка" name="note" value={m.note} />
                    </AdminForm>
                  </Disclosure>
                </li>
              ))}</ul></Disclosure>}
          </>
          ) : (
            <Empty title="Сообщений пока нет" />
          )}
        </Section>
      )}
    </Frame>
  );
}
