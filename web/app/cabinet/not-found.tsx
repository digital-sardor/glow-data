import Link from "next/link";
import { Stack } from "../../components/ui";

export default function CabinetNotFound() {
  return <Stack><h1>Не найдено</h1><Link href="/cabinet">Вернуться на «Сегодня»</Link></Stack>;
}
