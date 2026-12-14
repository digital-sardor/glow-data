import type { KeyboardEvent } from "react";

// Выбор внутри локальной группы. Не применять к кнопкам отправки формы.
export function choiceKeys(event: KeyboardEvent<HTMLElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;
  const options = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>(
    ':scope > button[type="button"]:is([role="radio"],[role="tab"]):enabled'
  ));
  const index = options.findIndex(option => option === event.target);
  if (index < 0) return;
  let next: number;
  switch (event.key) {
    case "Home": next = 0; break;
    case "End": next = options.length - 1; break;
    case "ArrowLeft": case "ArrowUp": next = (index + options.length - 1) % options.length; break;
    case "ArrowRight": case "ArrowDown": next = (index + 1) % options.length; break;
    default: return;
  }
  event.preventDefault();
  options[next].focus();
  options[next].click();
}
