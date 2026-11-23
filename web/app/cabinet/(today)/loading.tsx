import { Skeleton } from "../../../components/ui/skeleton";

/* Только для «Сегодня»: группа (today) не накрывает вложенные экраны, у которых чужая запись должна отвечать 404. */
export default function Loading() { return <Skeleton kind="today" />; }
