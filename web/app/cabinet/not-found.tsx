import { ActionLink, Empty } from "../../components/ui";

export default function CabinetNotFound() {
  return <div className="page">
    <header className="page-head"><h1>Не найдено</h1></header>
    <Empty icon="search" title="Такой записи нет в вашем кабинете." action={<ActionLink href="/cabinet" variant="primary" icon="today">Вернуться на «Сегодня»</ActionLink>}>
      Возможно, ссылка устарела или запись принадлежит другому кабинету.
    </Empty>
  </div>;
}
