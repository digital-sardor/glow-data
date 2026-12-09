import { ActionLink, AlertRow, Button, Icon, Section } from "../../components/ui";

/* Чистовик (ночь 10.12): основы кита — шкалы, глубина, движение и состояния всех базовых элементов.
   Цифры в образцах — из контрольного примера docs/domain.md (Дилноза, партия B, 1 000 000 сум). */
const type = [
  ["--t-display", "Глава книги", 700, "var(--tr-display)"],
  ["--t-h1", "Заголовок экрана", 700, "var(--tr-display)"],
  ["--t-h2", "Крупный блок", 700, "var(--tr-title)"],
  ["--t-h3", "Заголовок блока", 650, "var(--tr-title)"],
  ["--t-body", "Основной текст 15 px", 500, "var(--tr-text)"],
  ["--t-ui", "Кнопка, строка админки 14 px", 600, "var(--tr-text)"],
  ["--t-sm", "Подпись 13 px", 500, "0"],
  ["--t-xs", "Подпись поля 12 px", 600, "0"],
] as const;
const radii = ["--r-xs", "--r-sm", "--r-btn-sm", "--r-md", "--r-lg", "--r-xl", "--r-pill"];
const motion = [
  ["Нажатие", "--d-press", "120 мс", "scale(.97), значки .96"],
  ["Цвет, наведение", "--d-fast", "120 мс", "ease"],
  ["Раскрытие, вкладка, меню", "--d-base", "200 мс", "--e-out (.23, 1, .32, 1)"],
  ["Выход", "--d-exit", "160 мс", "быстрее входа"],
  ["Лист снизу", "--d-sheet", "360 мс", "--e-sheet (.32, .72, 0, 1)"],
  ["График", "--d-draw", "360 мс", "один раз, opacity и scale"],
  ["Лесенка строк", "--stagger", "30 мс", "не больше 5 шагов"],
];

export function KitFoundations() {
  return <>
    <Section title="Шкала текста" icon="tag" description="Четыре насыщенности: 500 текст, 600 подпись, 650 заголовок и кнопка, 700 экран и число.">
      <div className="kit-type">{type.map(([token, label, weight, tracking]) => <div key={token}>
        <code>{token}</code>
        <p style={{ fontSize: `var(${token})`, fontWeight: weight, letterSpacing: tracking, lineHeight: 1.2 }}>{label}</p>
      </div>)}</div>
      <p className="kit-number num"><b>1&nbsp;000&nbsp;000</b> <span className="unit">сум</span><small>Число — 700, табличные цифры, «сум» мельче и тише</small></p>
    </Section>

    <Section title="Радиусы и глубина" icon="stock" description="Карточка — линия без тени. Тень только у поднятого: меню, лист, тост.">
      <div className="kit-radii">{radii.map(token => <div key={token}><i style={{ borderRadius: `var(${token})` }} /><code>{token}</code></div>)}</div>
      <div className="kit-depth">
        <div>Карточка · линия</div>
        <div style={{ boxShadow: "var(--shadow-2)" }}>Меню · --shadow-2</div>
        <div style={{ boxShadow: "var(--shadow-3)" }}>Лист · --shadow-3</div>
      </div>
    </Section>

    <Section title="Движение" icon="refresh" description="Только transform и opacity. При «уменьшить движение» — сразу. С клавиатуры (⌘K, Esc) — без анимации.">
      <table className="tbl kit-motion"><thead><tr><th>Что</th><th>Токен</th><th className="num">Время</th><th>Кривая</th></tr></thead>
        <tbody>{motion.map(([what, token, time, curve]) => <tr key={token}><td>{what}</td><td><code>{token}</code></td><td className="num">{time}</td><td>{curve}</td></tr>)}</tbody></table>
    </Section>

    <Section title="Состояния кнопок" icon="check" description="Наведение — только при мыши. Фокус — кольцо 2 px. Выключенная кнопка без подсказки.">
      <div className="kit-states">
        {["Покой", "Наведение", "Нажатие", "Фокус", "Выключено", "Загрузка"].map((state, index) => <div key={state}>
          <small>{state}</small>
          <button className={`btn btn-primary ${["", "kit-hover", "kit-press", "kit-focus", "", ""][index]}`} disabled={index === 4} aria-busy={index === 5 || undefined} tabIndex={-1}>
            {index === 5 && <span className="spinner" aria-hidden="true" />}{index === 5 ? "Сохраняем…" : "Завершить"}
          </button>
          <button className={`btn ${["", "kit-hover", "kit-press", "kit-focus", "", ""][index]}`} disabled={index === 4} tabIndex={-1}>Записать</button>
        </div>)}
      </div>
    </Section>

    <Section title="Сегменты, выбор, строки-алерты" icon="columns">
      <div className="seg" role="group" aria-label="Вид"><button type="button" aria-pressed="true">День</button><button type="button">Неделя</button><button type="button">Месяц</button></div>
      <div className="chips" role="radiogroup" aria-label="Следующий этап">
        <button type="button" className="chip" role="radio" aria-checked="false">через 2 недели</button>
        <button type="button" className="chip" role="radio" aria-checked="true">через 3–4 недели</button>
        <button type="button" className="chip" role="radio" aria-checked="false">точная дата</button>
      </div>
      <AlertRow tone="warn" icon="clock" title="Есть незакрытые приёмы" action={<Button size="sm">Закрыть приём</Button>}>19 ноября · 11:00 · Дилноза</AlertRow>
      <AlertRow tone="accent" icon="advance" title="Останется аванса 1 000 000 сум">Списано 1 000 000 из 2 000 000</AlertRow>
      <AlertRow tone="bad" icon="debt" title="Долг 300 000 сум" action={<Button size="sm" icon="cash">Принять</Button>}>Визит на 800 000 · оплачено 500 000</AlertRow>
      <AlertRow icon="today" title="Свободный день" action={<ActionLink href="#quick-appointment" size="sm" icon="plus">Записать</ActionLink>} />
      <div className="toast kit-static" role="status"><Icon name="success" />Приём завершён · из аванса 1 000 000 сум</div>
    </Section>
  </>;
}
