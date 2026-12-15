import Link from "next/link";
import styles from "./owner-insights.module.css";
import { InboxDesk } from "./inbox-desk";
import { ActionLink, Disclosure, Empty, Icon, Input, PageHeader, Section } from "../../components/ui";
import { CopyText } from "./copy-text";
import { AdminForm } from "./form";
import { Frame, Hidden, Pick, TextBox, Views } from "./parts";
import { readAdmin } from "./data";
import { today, tashkentDay, day, inboxStates, cabinetUrl, cabinetLabels, type Inbox, type Cabinet, type Message } from "./model";
const replies = [
  { label: "Скопировать подтверждение", text: "Спасибо, что написали. Я посмотрю и вернусь с ответом." },
  { label: "Скопировать ответ об исправлении", text: "Исправление готово. Проверьте, пожалуйста, в своём кабинете." },
];

export async function InboxScreen({ params }: { params: Record<string, string | undefined> }) {
  const [data, rows] = await Promise.all([readAdmin<Inbox>("messages"), readAdmin<Cabinet[]>("cabinets")]);
  const labels = cabinetLabels(rows);
  const names = new Map(rows.map((c) => [c.cabinet_id, labels.label(c)])),
    view = params.view === "news" || params.view === "announcement" ? params.view : "inbox";
  const messages = data.inbox.filter((m) => (!params.cabinet || m.cabinet_id === params.cabinet) && (!params.tag || m.tag === params.tag));
  const news = data.news.find((n) => n.id === params.edit);
  const rank = { new: 0, working: 1, resolved: 2 } as Record<string, number>;
  const date=today();
  const pending=messages.filter(m=>m.status!=="resolved");
  const filters=[
    {key:"open",title:"Открытые",rows:pending},
    {key:"new",title:"Новые",rows:pending.filter(m=>m.status==="new")},
    {key:"working",title:"В работе",rows:pending.filter(m=>m.status==="working")},
    {key:"waiting",title:"С прошлых дней",rows:pending.filter(m=>m.status==="new" && tashkentDay(m.submitted_at)<date)},
  ];
  const selected=filters.find(item=>item.key===params.status)??filters[0];
  const url=(status:string)=>{
    const query=new URLSearchParams();
    if(params.cabinet)query.set("cabinet",params.cabinet);
    if(params.tag)query.set("tag",params.tag);
    if(status!=="open")query.set("status",status);
    return "/admin/inbox"+(query.size?"?"+query.toString():"");
  };
  const open=[...selected.rows].sort((x,y)=>rank[x.status]-rank[y.status] || x.submitted_at.localeCompare(y.submitted_at));
  const done = selected.key==="open" ? messages.filter(m => m.status === "resolved") : [];
  return (
    <Frame section="inbox">
      <PageHeader
        title="Сообщения"
        subtitle={view === "inbox"
          ? `Новых ${messages.filter(m => m.status === "new").length} · В работе ${messages.filter(m => m.status === "working").length}`
          : view === "news" ? "Новости для кабинетов" : "Сообщение для всех кабинетов"}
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
          count={open.length}
          description={params.cabinet || params.tag ? [params.cabinet && (names.get(params.cabinet) ?? "Кабинет"), params.tag].filter(Boolean).join(" · ") : undefined}
          action={
            (params.cabinet || params.tag) && (
              <ActionLink href="/admin/inbox" size="sm" variant="ghost">
                Все сообщения
              </ActionLink>
            )
          }
        >
          {messages.length>0 && <nav aria-label="Статусы обращений" className={styles.filters}>
            {filters.map(filter=><Link key={filter.key} href={url(filter.key)} prefetch={false}
              aria-current={filter===selected?"page":undefined}>{filter.title} <span>{filter.rows.length}</span></Link>)}
          </nav>}
          {selected.key==="waiting" && <p className="small muted">Новые обращения до сегодняшнего дня, сначала самые ранние.</p>}
          {messages.length ? (<>
            {open.length ? <MessageList rows={open} names={names} /> : <p className="small muted">{selected.key==="open"?"Все обращения разобраны.":"В этом фильтре обращений нет."}</p>}
            {done.length > 0 && <Disclosure quiet summary={"Решённые · " + done.length}>
              <MessageList rows={done} names={names} />
            </Disclosure>}
          </>
          ) : (
            <Empty title={params.cabinet || params.tag ? "Нет сообщений по этому фильтру" : "Сообщений пока нет"} />
          )}
        </Section>
      )}
    </Frame>
  );
}


function MessageList({ rows, names }: { rows: Message[]; names: Map<string, string> }) {
  if (!rows.length) return null;
  const groups = new Map<string, Message[]>();
  for (const message of rows) {
    const key = message.body.trim().replace(/\s+/g, " ");
    const group = groups.get(key);
    if (group) group.push(message);
    else groups.set(key, [message]);
  }
  return <>
    <InboxDesk items={rows.map(message => ({
      name: names.get(message.cabinet_id) ?? "Кабинет", message, reply: <MessageReply message={message} />,
    }))} />
    <ul className="adm-mobile list adm-inbox-mobile">
      {[...groups.values()].map(group => <li key={group[0].id}>
        {group.length === 1 ? <CompactMessage message={group[0]} name={names.get(group[0].cabinet_id)} /> :
          <details className="disclosure disclosure-quiet adm-inbox-item">
            <summary>
              <span className="adm-inbox-preview">
                <b data-layout-ok="">{group[0].body}</b>
                <span>Повторов · {group.length}</span>
                <MessageStatus items={group} />
              </span>
              <span className="btn btn-secondary">Открыть<Icon name="chevron-down" /></span>
            </summary>
            <div className="disclosure-body">
              {group.map(message => <CompactMessage key={message.id} message={message} name={names.get(message.cabinet_id)} />)}
            </div>
          </details>}
      </li>)}
    </ul>
  </>;
}

function MessageStatus({ items }: { items: Message[] }) {
  const counts = new Map<Message["status"], number>();
  for (const item of items) counts.set(item.status, (counts.get(item.status) ?? 0) + 1);
  return <span className="adm-inbox-status">{Array.from(counts, ([status, count]) =>
    <span key={status} data-state={status}>{inboxStates[status]}{counts.size > 1 && ` · ${count}`}</span>)}</span>;
}

function CompactMessage({ message, name }: { message: Message; name?: string }) {
  return <details className="disclosure disclosure-quiet adm-inbox-item">
    <summary>
      <span className="adm-inbox-preview">
        <b>{name || "Кабинет"}</b>
        <span data-layout-ok="">{message.body}</span>
        <MessageStatus items={[message]} />
      </span>
      <span className="btn btn-secondary">Ответить</span>
    </summary>
    <div className="disclosure-body">
      <p className="small muted">{day(message.submitted_at)} · {inboxStates[message.status]}</p>
      <p className="admin-text">{message.body}</p>
      <MessageReply message={message} />
    </div>
  </details>;
}

function MessageReply({ message }: { message: Message }) {
  return <>
    <ActionLink href={cabinetUrl(message.cabinet_id)} variant="ghost">Карточка кабинета</ActionLink>
    <AdminForm op="inbox" label="Сохранить разбор">
      <Hidden name="id" value={message.id} />
      <Hidden name="cabinet_id" value={message.cabinet_id} />
      <Pick name="status" label="Статус сообщения" value={message.status} values={inboxStates} />
      <Disclosure quiet summary="Шаблоны ответа">
        <p className="small muted">Скопируйте текст и отправьте его в чате с косметологом. Заметка видна только в панели сервиса.</p>
        {replies.map(reply => <div className="stack-sm" key={reply.label}>
          <p>{reply.text}</p>
          <div><CopyText text={reply.text} label={reply.label} /></div>
        </div>)}
      </Disclosure>
      <Input name="tag" label="Тема запроса" defaultValue={message.tag} maxLength={80}
        hint="Сообщения с одинаковой меткой считаются вместе в разделе «Продукт»." />
      <TextBox label="Внутренняя заметка" name="note" value={message.note} />
    </AdminForm>
  </>;
}
