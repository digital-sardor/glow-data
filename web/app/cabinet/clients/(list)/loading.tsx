import { Skeleton } from "../../../../components/ui/skeleton";

/* Только для списка: карточка клиента (вложенный экран) отвечает 404 на чужой адрес до начала потока. */
export default function Loading() { return <Skeleton kind="clients" />; }
