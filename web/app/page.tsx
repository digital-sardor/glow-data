import Link from "next/link";
import { redirect } from "next/navigation";
import { hadSession } from "../lib/session";

/* Главная для гостя (A-081, B-082): польза одной фразой, две кнопки одного калибра и фрагмент продукта.
   Цифры фрагмента — из контрольного примера docs/domain.md: третья процедура курса, партия B, 1 000 000 сум из аванса. */
export default async function Home() {
  // The cabinet verifies the session. The home page can load without a database.
  if (await hadSession()) redirect("/cabinet");
  return <main className="auth landing">
    <div className="landing-copy">
      <div className="auth-brand"><span className="brand-mark" aria-hidden="true">GD</span>Glow Data</div>
      <h1>Кабинет косметолога, который помнит всё за&nbsp;вас</h1>
      <p className="landing-lead">Клиенты, фото до и после, план курса, препараты по партиям и деньги — в телефоне у кушетки. Приём закрывается за полминуты.</p>
      <div className="landing-actions">
        <Link className="btn btn-primary btn-lg" href="/cabinet">Открыть кабинет</Link>
        <Link className="btn btn-lg" href="/register">Создать кабинет</Link>
      </div>
      <p className="landing-note">Тестовая версия на вымышленных данных.</p>
    </div>
    <figure className="landing-glimpse" aria-label="Пример: закрытие приёма">
      <div className="lg-card">
        <div className="lg-head">
          <span className="lg-avatar" aria-hidden="true">Д</span>
          <div><b>Дилноза</b><small>19 ноября · процедура 3 из 4</small></div>
          <span className="tag tag-accent">Сейчас</span>
        </div>
        <ul className="lg-rows">
          <li><span>Препарат</span><b>Партия B · 1 шприц</b></li>
          <li><span>Из аванса</span><b className="num">1&nbsp;000&nbsp;000 <i>сум</i></b></li>
          <li><span>Следующий этап</span><b>через 3–4 недели</b></li>
        </ul>
        <div className="lg-total">
          <span>Останется аванса</span>
          <b className="num">1&nbsp;000&nbsp;000 <i>сум</i></b>
        </div>
        <span className="lg-button" aria-hidden="true">Завершить</span>
      </div>
      <figcaption>Так выглядит закрытие приёма: один экран, точные суммы.</figcaption>
    </figure>
  </main>;
}
