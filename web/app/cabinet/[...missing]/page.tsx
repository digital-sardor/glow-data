import { notFound } from "next/navigation";

// Любой неизвестный адрес внутри кабинета показывает фирменную страницу «Не найдено» с меню кабинета.
export default function MissingCabinetPage() {
  notFound();
}
