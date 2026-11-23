import { Skeleton } from "../../../components/ui/skeleton";

/* Каркас вместо белого экрана при медленной сети (находка T2-04). Вложенных экранов с 404 здесь нет. */
export default function Loading() { return <Skeleton kind="report" />; }
