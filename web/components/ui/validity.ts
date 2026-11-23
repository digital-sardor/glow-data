import type { FormEvent } from "react";

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/* Подсказки браузера («Please fill out this field») — своими словами на русском, на любом языке системы.
   Проверку делает сам браузер; мы только подменяем текст. Текст сбрасывается, как только поле меняют. */
function message(field: Field) {
  const v = field.validity;
  const input = field instanceof HTMLInputElement ? field : null;
  if (v.valueMissing) {
    if (field instanceof HTMLSelectElement) return "Выберите значение из списка.";
    if (input?.type === "date") return "Укажите дату.";
    if (input?.type === "time") return "Укажите время.";
    if (input?.type === "file") return "Выберите файл.";
    // Галочка-подтверждение («Да, приём был сегодня», «Да, вернуть больше аванса»): её смысл — в title или в подписи.
    if (input?.type === "checkbox") return input.title || `Отметьте «${input.closest("label")?.textContent?.trim() ?? "подтверждение"}», чтобы продолжить.`;
    return "Заполните это поле.";
  }
  if (v.badInput) return input?.type === "date" ? "Введите дату полностью." : input?.type === "time" ? "Введите время полностью." : "Введите число.";
  if (v.typeMismatch) return input?.type === "email" ? "Введите адрес почты, например name@example.com." : "Проверьте формат.";
  if (v.rangeUnderflow) return input?.type === "date" ? "Дата слишком ранняя." : `Не меньше ${input?.min}.`;
  if (v.rangeOverflow) return input?.type === "date" ? "Дата слишком поздняя." : `Не больше ${input?.max}.`;
  if (v.stepMismatch) return "Введите целое число.";
  if (v.tooShort) return `Не короче ${(field as HTMLInputElement).minLength} знаков.`;
  if (v.tooLong) return `Не длиннее ${(field as HTMLInputElement).maxLength} знаков.`;
  if (v.patternMismatch) return field.title || "Проверьте формат.";
  return "";
}

const isField = (target: EventTarget): target is Field =>
  target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement;

/** Разложить на <form {...russianValidity}>. */
export const russianValidity = {
  onInvalidCapture(event: FormEvent) {
    if (!isField(event.target)) return;
    event.target.setCustomValidity("");
    if (!event.target.validity.valid) event.target.setCustomValidity(message(event.target));
  },
  onInputCapture(event: FormEvent) { if (isField(event.target)) event.target.setCustomValidity(""); },
  onChangeCapture(event: FormEvent) { if (isField(event.target)) event.target.setCustomValidity(""); },
};
