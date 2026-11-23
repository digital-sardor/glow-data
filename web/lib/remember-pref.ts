/** Запомнить настройку в кабинете из браузера: фоновый запрос, переживает переход на другую страницу. Ошибка не важна —
    в худшем случае настройку запомним в следующий раз. */
export function rememberPref(key: string, value: string) {
  void fetch("/api/prefs", { method: "POST", keepalive: true, headers: { "content-type": "application/json" },
    body: JSON.stringify({ key, value }) }).catch(() => {});
}
