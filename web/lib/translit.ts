/* Поиск по имени на кириллице и латинице (находка U № 7): «Sevara» находит «Севара», «Xasanova» — «Хасанова».
   Обе записи сводятся к одному латинскому скелету; узбекские буквы и апострофы учтены. */
export const cyr: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "j", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n",
  о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "x", ц: "s", ч: "ch", ш: "sh", щ: "sh", ъ: "", ы: "i", ь: "",
  э: "e", ю: "yu", я: "ya", ў: "o", қ: "q", ғ: "g", ҳ: "x",
};
export function searchKey(text: string) {
  return text.toLowerCase()
    .replace(/[а-яёўқғҳ]/g, letter => cyr[letter] ?? letter)
    .replace(/['ʻʼ‘’`]/g, "")
    .replace(/kh|h/g, "x").replace(/zh/g, "j").replace(/ts/g, "s").replace(/w/g, "v").replace(/ye/g, "e").replace(/c(?!h)/g, "k")
    .replace(/\s+/g, " ").trim();
}
/** Совпадает ли имя с запросом: по кириллице как есть или по латинскому скелету. */
export function nameMatches(name: string, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return name.toLowerCase().includes(q) || searchKey(name).includes(searchKey(q));
}
